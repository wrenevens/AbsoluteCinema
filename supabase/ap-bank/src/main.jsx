import React, { Suspense, lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDownLeft,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Eye,
  EyeOff,
  House,
  Landmark,
  List,
  LogOut,
  Menu,
  Plus,
  QrCode,
  ShieldCheck,
  Sparkles,
  Store,
  Wallet,
} from 'lucide-react';
import {
  auth,
  bank,
  date,
  demoAvailable,
  forgetId,
  money,
  paymentReference,
  rememberId,
  shortRef,
} from './api.js';
import { BankingPanel, MerchantPanel, OperationsPanel, SupportPanel } from './panels.jsx';
import { Dialog, Notice, PageTitle, useQuery } from './ui.jsx';
import './styles.css';
import './mobile.css';

const FuturePanel = lazy(() =>
  import('./future.jsx').then((module) => ({ default: module.FuturePanel })),
);

const pages = {
  overview: [House, 'Overview'],
  activity: [List, 'Activity'],
  deposit: [Banknote, 'Cash deposit'],
  pay: [QrCode, 'Scan to pay'],
  future: [Sparkles, 'Future Lab'],
  merchant: [Store, 'Merchant'],
  operations: [ShieldCheck, 'Operations'],
  support: [CircleHelp, 'Support'],
};
const personas = { personal: 'Personal demo', merchant: 'Merchant demo', operator: 'Staff demo' };
const params = new URLSearchParams(location.search);
const initialReference = paymentReference(params.get('pay'));
const initialPage = initialReference
  ? 'pay'
  : params.get('view') === 'future'
    ? 'future'
    : 'overview';

export function Brand() {
  return (
    <div className="brand">
      <div className="brand-icon">
        <Landmark size={23} strokeWidth={1.9} />
      </div>
      <div>
        <strong>AP Bank</strong>
        <small>With you to the future</small>
      </div>
    </div>
  );
}

function AuthScreen({ onDemo, recovery }) {
  const [mode, setMode] = useState(recovery ? 'recovery' : 'signin');
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState(null);
  useEffect(() => {
    if (recovery) setMode('recovery');
  }, [recovery]);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      if (!auth) throw new Error('Supabase will be available after the app is configured.');
      const redirectTo = location.origin + '/';
      let response;
      if (mode === 'signin') response = await auth.auth.signInWithPassword({ email, password });
      if (mode === 'register')
        response = await auth.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectTo },
        });
      if (mode === 'forgot')
        response = await auth.auth.resetPasswordForEmail(email, { redirectTo });
      if (mode === 'recovery') response = await auth.auth.updateUser({ password });
      if (response.error) throw new Error(response.error.message);
      if (mode === 'recovery') location.href = '/';
      else if (mode === 'register' && !response.data.session)
        setFeedback({ text: 'Check your email to confirm your account.' });
      else if (mode === 'forgot')
        setFeedback({
          text: 'If this address is registered, check your email for a recovery link.',
        });
    } catch (error) {
      setFeedback({ text: error.message, error: true });
    } finally {
      setBusy(false);
    }
  }
  const heading = {
    signin: 'Welcome to AP Bank',
    register: 'Create your account',
    forgot: 'Recover your account',
    recovery: 'Choose a new password',
  }[mode];
  return (
    <div className="auth-shell">
      <div className="auth-brand">
        <Brand />
        <div className="auth-copy">
          <div className="auth-mark">
            <Landmark size={56} strokeWidth={1.4} />
          </div>
          <h2>
            With you to
            <br />
            the future.
          </h2>
          <p>Accounts, cash deposits and QR payments.</p>
        </div>
        <span className="auth-note">School project · Simulated funds</span>
      </div>
      <div className="auth-content">
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        <div className="auth-form">
          <h1>{heading}</h1>
          <p>
            {mode === 'signin'
              ? 'Sign in to manage your accounts.'
              : 'Use your verified email to access AP Bank.'}
          </p>
          <form onSubmit={submit} className="form-stack">
            {mode !== 'recovery' && (
              <label>
                Email address
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>
            )}
            {mode !== 'forgot' && (
              <label>
                Password
                <input
                  type="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={mode === 'signin' ? 1 : 8}
                  required
                />
              </label>
            )}
            {feedback && <Notice danger={feedback.error}>{feedback.text}</Notice>}
            <button className="button primary wide" disabled={busy}>
              {busy
                ? 'Please wait…'
                : {
                    signin: 'Sign in',
                    register: 'Create account',
                    forgot: 'Send recovery link',
                    recovery: 'Update password',
                  }[mode]}{' '}
              <ArrowRight size={17} />
            </button>
          </form>
          {mode === 'signin' ? (
            <div className="auth-options">
              <button
                onClick={() => {
                  setMode('register');
                  setFeedback(null);
                }}
              >
                Create an account
              </button>
              <button
                onClick={() => {
                  setMode('forgot');
                  setFeedback(null);
                }}
              >
                Forgot password?
              </button>
            </div>
          ) : (
            <button
              className="text-button"
              onClick={() => {
                setMode('signin');
                setFeedback(null);
              }}
            >
              <ArrowLeft size={15} /> Back to sign in
            </button>
          )}
          {demoAvailable && mode !== 'recovery' && (
            <div className="demo-entry">
              <button className="button secondary wide" onClick={onDemo}>
                Explore the local demo <ArrowUpRight size={16} />
              </button>
              <small>Try a preloaded account with simulated funds.</small>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function accountName(accounts, email) {
  return (
    accounts.find((account) => account.kind === 'personal')?.name ??
    accounts[0]?.name ??
    email?.split('@')[0] ??
    'there'
  );
}

function App() {
  const [persona, setPersona] = useState(() =>
    demoAvailable ? sessionStorage.getItem('ap-bank-demo-persona') : null,
  );
  const [session, setSession] = useState(null),
    [ready, setReady] = useState(!auth),
    [recovery, setRecovery] = useState(location.hash.includes('type=recovery'));
  const [page, setPage] = useState(initialPage),
    [drawer, setDrawer] = useState(false);
  const [overview, setOverview] = useState(null),
    [bankError, setBankError] = useState(''),
    [accountId, setAccountId] = useState('');
  const [refresh, setRefresh] = useState(0),
    [newAccount, setNewAccount] = useState(false),
    [receipt, setReceipt] = useState(null);
  const [futurePurchase, setFuturePurchase] = useState(null);
  const active = persona || session?.user.id;
  useEffect(() => {
    if (!auth) return;
    auth.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const {
      data: { subscription },
    } = auth.auth.onAuthStateChange((event, sessionValue) => {
      setSession(sessionValue);
      setReady(true);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!drawer) return;
    const close = (event) => {
      if (event.key === 'Escape') setDrawer(false);
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [drawer]);
  useEffect(() => {
    if (!active) return;
    let current = true;
    bank(persona, 'overview')
      .then((value) => {
        if (current) {
          setOverview(value);
          setBankError('');
          setAccountId((old) =>
            value.accounts.some((a) => a.id === old) ? old : (value.accounts[0]?.id ?? ''),
          );
        }
      })
      .catch((error) => {
        if (current) setBankError(error.message);
      });
    return () => {
      current = false;
    };
  }, [active, persona, refresh]);
  function go(next, purchase = null) {
    setFuturePurchase(purchase);
    setPage(next);
    setDrawer(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function demo(next) {
    if (next) sessionStorage.setItem('ap-bank-demo-persona', next);
    else sessionStorage.removeItem('ap-bank-demo-persona');
    setOverview(null);
    setBankError('');
    setPersona(next);
    setAccountId('');
    setDrawer(false);
    setFuturePurchase(null);
    setPage(next === 'merchant' ? 'merchant' : next === 'operator' ? 'operations' : initialPage);
  }
  async function signout() {
    if (persona) {
      demo(null);
      return;
    }
    await auth?.auth.signOut();
    setOverview(null);
    setAccountId('');
    setPage('overview');
  }
  if (recovery || (!active && ready))
    return <AuthScreen recovery={recovery} onDemo={() => demo('personal')} />;
  if (!ready && !persona)
    return (
      <div className="loading">
        <Brand />
        <p>Opening your workspace…</p>
      </div>
    );
  const accounts = overview?.accounts ?? [];
  const selected = accounts.find((account) => account.id === accountId);
  const merchant =
    selected?.kind === 'merchant'
      ? selected
      : accounts.find((account) => account.kind === 'merchant');
  const personal =
    selected?.kind === 'personal'
      ? selected
      : accounts.find((account) => account.kind === 'personal');
  const name = accountName(accounts, session?.user.email);
  const reload = () => setRefresh((value) => value + 1);
  const shared = {
    persona,
    accounts,
    selected,
    personal,
    merchant,
    go,
    reload,
    refresh,
    onReceipt: setReceipt,
    userId: overview?.userId,
    staffRole: overview?.staffRole,
  };
  return (
    <div className="app-shell">
      {drawer && (
        <button
          className="mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside className={`sidebar${drawer ? ' expanded' : ''}`}>
        <Brand />
        <nav aria-label="Bank navigation">
          <div className="nav-kicker">BANKING</div>
          {['overview', 'activity', 'deposit', 'pay'].map((key) => (
            <Nav key={key} id={key} page={page} go={go} />
          ))}
          <div className="nav-kicker secondary-kicker">WORKSPACE</div>
          <Nav id="future" page={page} go={go} />
          <Nav id="merchant" page={page} go={go} />
          {overview?.staffRole && <Nav id="operations" page={page} go={go} />}
          <Nav id="support" page={page} go={go} />
        </nav>
        <div className="sidebar-foot">
          <div className="sandbox-icon">
            <ShieldCheck size={18} />
          </div>
          <div>
            <strong>School project</strong>
            <span>Simulated funds</span>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="crumb">
            <span className="mobile-wordmark">AP Bank</span>
            <span>Banking</span>
            <ChevronRight size={15} />
            <strong>{pages[page]?.[1]}</strong>
          </div>
          <div className="user-area">
            {persona && (
              <label className="workspace-picker">
                <span className="status-dot" />
                <select
                  aria-label="Demo workspace"
                  value={persona}
                  onChange={(e) => demo(e.target.value)}
                >
                  {Object.entries(personas).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} />
              </label>
            )}
            <div className="avatar" title={name}>
              {name
                .split(' ')
                .slice(0, 2)
                .map((word) => word[0])
                .join('')
                .toUpperCase()}
            </div>
            <button
              className="icon-button exit"
              aria-label="Sign out"
              title="Sign out"
              onClick={signout}
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main className="content">
          {bankError && <Notice danger>{bankError}</Notice>}
          {!overview && !bankError ? (
            <div className="page-loading">Loading your accounts…</div>
          ) : (
            <>
              {page === 'overview' && (
                <Dashboard
                  {...shared}
                  name={name}
                  setAccountId={setAccountId}
                  openNew={() => setNewAccount(true)}
                />
              )}
              {page === 'activity' && <ActivityPage {...shared} setAccountId={setAccountId} />}
              {(page === 'deposit' || page === 'pay') && (
                <BankingPanel
                  key={`${page}:${active}`}
                  {...shared}
                  page={page}
                  initialReference={initialReference}
                />
              )}
              {page === 'merchant' && <MerchantPanel key={active} {...shared} />}
              {page === 'future' && (
                <Suspense fallback={<div className="page-loading">Opening Future Lab…</div>}>
                  <FuturePanel
                    key={active}
                    persona={persona}
                    userId={overview?.userId}
                    purchase={futurePurchase}
                  />
                </Suspense>
              )}
              {page === 'operations' && overview?.staffRole && (
                <OperationsPanel key={active} {...shared} />
              )}
              {page === 'support' && <SupportPanel {...shared} />}
            </>
          )}
        </main>
        <footer className="footer">
          <span>AP Bank</span>
          <span>With you to the future</span>
        </footer>
      </div>
      <nav className="mobile-dock" aria-label="Mobile banking">
        {[
          ['overview', 'Home'],
          ['activity', 'Activity'],
          ['pay', 'Scan'],
          ['future', 'Future Lab'],
        ].map(([id, label]) => {
          const [Icon] = pages[id];
          return (
            <button
              key={id}
              type="button"
              aria-current={page === id ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <Icon size={20} />
              <span>{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          aria-expanded={drawer}
          aria-label="More banking options"
          onClick={() => setDrawer(!drawer)}
        >
          <Menu size={20} />
          <span>More</span>
        </button>
      </nav>
      {newAccount && <AccountDialog {...shared} close={() => setNewAccount(false)} />}
      {receipt && (
        <ReceiptDialog persona={persona} request={receipt} close={() => setReceipt(null)} />
      )}
    </div>
  );
}

function Nav({ id, page, go }) {
  const [Icon, label] = pages[id];
  return (
    <button
      className={`nav-item${page === id ? ' active' : ''}`}
      onClick={() => go(id)}
      aria-current={page === id ? 'page' : undefined}
    >
      <Icon size={18} strokeWidth={1.85} />
      <span>{label}</span>
      {page === id && <span className="nav-active-mark" />}
    </button>
  );
}

function Dashboard({
  persona,
  accounts,
  selected,
  name,
  go,
  setAccountId,
  openNew,
  refresh,
  onReceipt,
}) {
  const [hidden, setHidden] = useState(false);
  const heading = name.includes(' ') ? name.split(' ')[0] : name;
  const hours = new Date().getHours();
  const greeting = hours < 12 ? 'Good morning' : hours < 18 ? 'Good afternoon' : 'Good evening';
  const query = useQuery(
    persona,
    'activity',
    { account_id: selected?.id, limit: 30 },
    refresh,
    Boolean(selected),
  );
  const activity = query.data ?? [];
  return (
    <>
      <PageTitle
        eyebrow="ACCOUNT OVERVIEW"
        title={`${greeting}, ${heading}.`}
        description="Here’s what’s happening with your money."
      >
        <button className="button secondary new-account" onClick={openNew}>
          <Plus size={17} /> Open account
        </button>
      </PageTitle>
      <div className="overview-grid">
        <section className="balance-card" aria-label="Available balance">
          <div className="balance-pattern" aria-hidden="true" />
          <div className="balance-top">
            <span className="balance-label">
              <Wallet size={16} /> Available balance
            </span>
            <button
              className="balance-eye"
              onClick={() => setHidden(!hidden)}
              aria-label={hidden ? 'Show balance' : 'Hide balance'}
            >
              {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <div className="balance-value">{hidden ? '••••••' : money(selected?.balance)}</div>
          <div className="balance-bottom">
            <div>
              <span>{selected?.kind === 'merchant' ? 'Merchant account' : 'Personal account'}</span>
              <strong>{selected ? `•••• ${selected.number.slice(-4)}` : 'No account yet'}</strong>
            </div>
            <div>
              <span>Currency</span>
              <strong>VND</strong>
            </div>
            {accounts.length > 1 && (
              <select
                className="balance-select"
                aria-label="Select account"
                value={selected?.id ?? ''}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.kind} · {a.number}
                  </option>
                ))}
              </select>
            )}
          </div>
        </section>
        <section className="quick-card">
          <h2>Quick actions</h2>
          <div className="quick-grid">
            <Quick
              icon={ArrowDownToLine}
              label="Deposit"
              detail="Add cash"
              onClick={() => go('deposit')}
            />
            <Quick
              icon={QrCode}
              label="Scan to pay"
              detail="Pay with QR"
              onClick={() => go('pay')}
            />
            <Quick
              icon={List}
              label="Activity"
              detail="View history"
              onClick={() => go('activity')}
            />
          </div>
        </section>
      </div>
      <CashFlow rows={activity} />
      <section className="panel recent">
        <div className="section-head">
          <div>
            <h2>Recent activity</h2>
            <p>Posted transactions on this account.</p>
          </div>
          <button className="text-button" onClick={() => go('activity')}>
            View all <ArrowRight size={15} />
          </button>
        </div>
        <Transactions
          rows={activity.slice(0, 5)}
          loading={query.loading}
          error={query.error}
          onSelect={(id) => onReceipt({ id, accountId: selected.id })}
        />
      </section>
    </>
  );
}

function Quick({ icon: Icon, label, detail, onClick }) {
  return (
    <button className="quick-tile" onClick={onClick}>
      <span className="quick-icon">
        <Icon size={22} />
      </span>
      <strong>{label}</strong>
      <small>{detail}</small>
    </button>
  );
}

function CashFlow({ rows }) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() + index - 6);
    const next = new Date(day);
    next.setDate(next.getDate() + 1);
    const records = rows.filter(
      (row) => new Date(row.postedAt) >= day && new Date(row.postedAt) < next,
    );
    return {
      label: date(day, { weekday: 'short' }),
      incoming: records
        .filter((x) => x.direction === 'in')
        .reduce((sum, item) => sum + Number(item.amount), 0),
      out: records
        .filter((x) => x.direction === 'out')
        .reduce((sum, item) => sum + Number(item.amount), 0),
    };
  });
  const maximum = Math.max(1, ...days.flatMap((day) => [day.incoming, day.out]));
  const scale = Math.ceil(maximum / 500000) * 500000;
  return (
    <section className="panel cash-flow">
      <div className="section-head">
        <div>
          <h2>Cash flow</h2>
          <p>Money in and out over the last 7 days</p>
        </div>
        <div className="legend">
          <span>
            <i /> Money in
          </span>
          <span>
            <i /> Money out
          </span>
        </div>
      </div>
      <div
        className="chart"
        role="img"
        aria-label={days
          .map((day) => `${day.label}: ${day.incoming} VND in, ${day.out} VND out`)
          .join('; ')}
      >
        <div className="chart-scale">
          {[1, 0.67, 0.33, 0].map((n) => (
            <span key={n}>{n === 0 ? '₫0' : `₫${((scale * n) / 1e6).toFixed(1)}m`}</span>
          ))}
        </div>
        <div className="chart-body">
          <div className="grid-lines" />
          <div className="bars">
            {days.map((day, i) => (
              <div className="bar-group" key={i}>
                <div className="bar-pair">
                  <div
                    className="bar in"
                    style={{ height: `${(day.incoming / scale) * 100}%` }}
                    title={money(day.incoming)}
                  />
                  <div
                    className="bar out"
                    style={{ height: `${(day.out / scale) * 100}%` }}
                    title={money(day.out)}
                  />
                </div>
                <span>{day.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function ActivityPage({ persona, selected, accounts, setAccountId, refresh, onReceipt }) {
  const [filter, setFilter] = useState('all'),
    [cursor, setCursor] = useState(null),
    [older, setOlder] = useState([]);
  useEffect(() => {
    setCursor(null);
    setOlder([]);
  }, [selected?.id, refresh]);
  const query = useQuery(
    persona,
    'activity',
    { account_id: selected?.id, limit: 25, before_time: cursor?.postedAt, before_id: cursor?.id },
    refresh,
    Boolean(selected),
  );
  const rows = [...older, ...(query.data ?? [])].filter(
    (row, index, all) => all.findIndex((item) => item.id === row.id) === index,
  );
  const visible = rows.filter((row) => filter === 'all' || row.direction === filter);
  return (
    <>
      <PageTitle
        eyebrow="YOUR ACCOUNTS"
        title="Activity"
        description="Review posted transactions and open receipts."
      />
      <section className="panel">
        <div className="section-head filters">
          <div className="segmented">
            {[
              ['all', 'All activity'],
              ['in', 'Money in'],
              ['out', 'Money out'],
            ].map(([id, label]) => (
              <button
                className={filter === id ? 'selected' : ''}
                key={id}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {accounts.length > 0 && (
            <select
              aria-label="Account"
              value={selected?.id ?? ''}
              onChange={(e) => setAccountId(e.target.value)}
            >
              {accounts.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.kind} · {a.number}
                </option>
              ))}
            </select>
          )}
        </div>
        <Transactions
          rows={visible}
          loading={query.loading}
          error={query.error}
          onSelect={(id) => onReceipt({ id, accountId: selected.id })}
        />
        {query.data?.length === 25 && (
          <button
            className="button secondary"
            onClick={() => {
              setOlder(rows);
              setCursor(query.data.at(-1));
            }}
          >
            Load more
          </button>
        )}
      </section>
    </>
  );
}

const types = {
  deposit: 'Cash deposit',
  payment: 'QR payment',
  seed: 'Demo funding',
  correction: 'Balance correction',
};
function Transactions({ rows, loading, error, onSelect }) {
  if (error) return <Notice danger>{error}</Notice>;
  if (!rows.length)
    return (
      <div className="empty">
        <List size={25} />
        <p>{loading ? 'Loading activity…' : 'No posted transactions yet.'}</p>
      </div>
    );
  return (
    <div className="table-wrap transactions-table">
      <table>
        <thead>
          <tr>
            <th>Transaction</th>
            <th>Date</th>
            <th className="number">Amount</th>
            <th>Status</th>
            <th>
              <span className="sr-only">Receipt</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const Icon = row.direction === 'in' ? ArrowDownLeft : ArrowUpRight;
            return (
              <tr key={row.id}>
                <td>
                  <div className="transaction-name">
                    <span className={`movement-icon ${row.direction}`}>
                      <Icon size={17} />
                    </span>
                    <div>
                      <strong>{types[row.kind] ?? 'Bank transaction'}</strong>
                      <small>#{shortRef(row.id)}</small>
                    </div>
                  </div>
                </td>
                <td>{date(row.postedAt)}</td>
                <td className={`number amount ${row.direction}`}>
                  {row.direction === 'in' ? '+' : '−'}
                  {money(row.amount)}
                </td>
                <td>
                  <span className="pill posted">
                    <i /> Posted
                  </span>
                </td>
                <td>
                  <button
                    className="icon-button row-end"
                    aria-label={`Open receipt ${shortRef(row.id)}`}
                    onClick={() => onSelect(row.id)}
                  >
                    <ChevronRight size={17} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function AccountDialog({ persona, reload, close, accounts, userId }) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [kind, setKind] = useState(
    accounts.some((a) => a.kind === 'personal') ? 'merchant' : 'personal',
  );
  const existing = accounts.some((a) => a.kind === kind);
  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    try {
      if (existing) {
        const key = `open-account:${userId}:${kind}`;
        await bank(persona, 'open_additional_account', { kind, reference: rememberId(key) });
        forgetId(key);
      } else await bank(persona, 'open_account', data);
      reload();
      close();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="Open a bank account" close={close}>
      <form className="form-stack" onSubmit={submit}>
        <label>
          Account type
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="personal">Personal</option>
            <option value="merchant">Merchant</option>
          </select>
        </label>
        {existing ? (
          <p className="muted">Create an additional account under your existing {kind} profile.</p>
        ) : (
          <label>
            Account holder or business name
            <input name="name" required minLength={2} maxLength={80} autoFocus />
          </label>
        )}
        {error && <Notice danger>{error}</Notice>}
        <button className="button primary" disabled={busy}>
          {busy ? 'Opening…' : 'Open account'}
        </button>
      </form>
    </Dialog>
  );
}

function ReceiptDialog({ persona, request, close }) {
  const { data, loading, error } = useQuery(persona, 'receipt_details', {
    account_id: request.accountId,
    reference: request.id,
  });
  return (
    <Dialog title="Transaction receipt" close={close}>
      {loading ? (
        <p>Retrieving receipt…</p>
      ) : error ? (
        <Notice danger>{error}</Notice>
      ) : (
        data && (
          <div className="receipt-body">
            <Brand />
            <h3>{types[data.kind]}</h3>
            <p className="receipt-amount">{money(data.amount)}</p>
            <dl>
              <dt>Transaction</dt>
              <dd>{data.id}</dd>
              <dt>Reference</dt>
              <dd>{data.reference}</dd>
              <dt>Account</dt>
              <dd>
                {data.accountName} · {data.accountNumber}
              </dd>
              {data.recipient && (
                <>
                  <dt>Recipient</dt>
                  <dd>{data.recipient}</dd>
                </>
              )}
              <dt>Posted</dt>
              <dd>
                {date(data.postedAt, {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                  year: 'numeric',
                })}
              </dd>
              {data.channel && (
                <>
                  <dt>Channel</dt>
                  <dd>{data.channel}</dd>
                </>
              )}
            </dl>
            <button className="button secondary no-print" onClick={() => window.print()}>
              <ArrowDownToLine size={16} /> Print or save
            </button>
          </div>
        )
      )}
    </Dialog>
  );
}

createRoot(document.getElementById('root')).render(<App />);
