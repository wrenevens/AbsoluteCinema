import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  Banknote,
  Check,
  Camera,
  Copy,
  KeyRound,
  Plus,
  QrCode,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Store,
  Wallet,
} from 'lucide-react';
import {
  bank,
  date,
  exportCsv,
  forgetId,
  money,
  paymentReference,
  rememberId,
  shortRef,
} from './api.js';
import { Dialog, Notice, PageTitle, useQuery } from './ui.jsx';

const labels = {
  requested: 'Requested',
  accepted: 'Cash accepted',
  review: 'Under review',
  posted: 'Posted',
  returned: 'Returned',
  cancelled: 'Cancelled',
  completed: 'Completed',
  open: 'Open',
  expired: 'Expired',
  approved: 'Approved',
  declined: 'Declined',
  resolved: 'Resolved',
  reviewing: 'Reviewing',
  active: 'Active',
  suspended: 'Suspended',
  closing: 'Counting cash',
  closed: 'Closed',
  pending: 'Pending',
  revoked: 'Revoked',
};
const fields = (event) => Object.fromEntries(new FormData(event.currentTarget));

function useAction() {
  const [pending, setPending] = useState(false),
    [error, setError] = useState(''),
    [success, setSuccess] = useState('');
  const lock = useRef(false);
  async function run(action, message = '') {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError('');
    setSuccess('');
    try {
      const result = await action();
      setSuccess(message);
      return result;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return { run, pending, error, success };
}

const Status = ({ value }) => (
  <span
    className={`pill ${['posted', 'completed', 'active', 'resolved'].includes(value) ? 'posted' : ['requested', 'review', 'accepted', 'pending', 'closing', 'approved'].includes(value) ? 'pending' : 'neutral'}`}
  >
    <i />
    {labels[value] ?? value}
  </span>
);
function Feedback({ action, query }) {
  return (
    <>
      {(action?.error || query?.error) && <Notice danger>{action?.error || query?.error}</Notice>}
      {action?.success && <Notice>{action.success}</Notice>}
    </>
  );
}
function Amount({ label = 'Amount (VND)', name = 'amount', defaultValue, allowZero = false }) {
  return (
    <label>
      {label}
      <input
        name={name}
        inputMode="numeric"
        pattern={allowZero ? '0|[1-9][0-9]{0,11}' : '[1-9][0-9]{0,11}'}
        placeholder="100000"
        defaultValue={defaultValue}
        required
        title="Enter a whole VND amount without separators"
      />
    </label>
  );
}
function AccountOptions({ accounts, name = 'account_id', value }) {
  return (
    <label>
      Bank account
      <select name={name} defaultValue={value} required>
        {accounts.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name} · {item.number} · {item.kind}
          </option>
        ))}
      </select>
    </label>
  );
}
function Empty({ children }) {
  return (
    <div className="empty">
      <Wallet size={23} />
      <p>{children}</p>
    </div>
  );
}
function PanelTitle({ title, description, children }) {
  return (
    <div className="section-head">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function BankingPanel(props) {
  return props.page === 'deposit' ? <DepositPanel {...props} /> : <PayPanel {...props} />;
}

function DepositPanel({ persona, accounts, selected, refresh, reload, onReceipt }) {
  const deposits = useQuery(persona, 'deposits', {}, refresh);
  const action = useAction();
  const [latest, setLatest] = useState('');
  const eligible = accounts.filter((a) => a.status === 'active');
  async function request(event) {
    event.preventDefault();
    const form = fields(event);
    await action.run(async () => {
      const key = `deposit:${form.account_id}:${form.amount}`;
      const data = await bank(persona, 'deposit_request', { ...form, reference: rememberId(key) });
      forgetId(key);
      setLatest(data.id);
      reload();
    }, 'Deposit reference created. Show it to the teller.');
  }
  return (
    <>
      <PageTitle
        eyebrow="BANKING"
        title="Cash deposit"
        description="Request a reference, then deposit cash with a teller."
      />
      <div className="detail-grid">
        <section className="panel">
          <PanelTitle
            title="Request a deposit"
            description="Funds become available after the teller’s cash acceptance is posted."
          />
          {eligible.length ? (
            <form className="form-stack" onSubmit={request}>
              <AccountOptions accounts={eligible} value={selected?.id} />
              <Amount label="Expected amount (VND)" />
              <button className="button primary" disabled={action.pending}>
                <Plus size={17} /> Create deposit reference
              </button>
            </form>
          ) : (
            <Empty>Open an active account to request a deposit.</Empty>
          )}
          <Feedback action={action} />
          {latest && (
            <div className="reference-box">
              <span>Deposit reference</span>
              <strong>{latest}</strong>
              <button
                className="button secondary"
                onClick={() =>
                  action.run(() => navigator.clipboard.writeText(latest), 'Reference copied.')
                }
              >
                <Copy size={15} /> Copy reference
              </button>
            </div>
          )}
        </section>
        <section className="panel process">
          <PanelTitle title="At the counter" />
          <ol>
            <li>Show your deposit reference.</li>
            <li>Confirm the amount counted by the teller.</li>
            <li>Check this page for your posted balance and receipt.</li>
          </ol>
        </section>
      </div>
      <section className="panel spaced">
        <PanelTitle
          title="Deposit history"
          description="Track requested, accepted and posted deposits."
        />
        <Feedback query={deposits} />
        {deposits.data?.length ? (
          <div className="record-list">
            {deposits.data.map((item) => (
              <div className="record" key={item.id}>
                <span className="movement-icon in">
                  <Banknote size={18} />
                </span>
                <div className="record-main">
                  <strong>{money(item.amount ?? item.declared)}</strong>
                  <small>
                    #{shortRef(item.id)} · {date(item.createdAt)}
                    {item.reason ? ` · ${item.reason}` : ''}
                  </small>
                </div>
                <Status value={item.status} />
                {item.journalId && (
                  <button
                    className="text-button"
                    onClick={() => onReceipt({ id: item.journalId, accountId: item.accountId })}
                  >
                    Receipt
                  </button>
                )}
                {item.status === 'requested' && (
                  <button
                    className="text-button"
                    disabled={action.pending}
                    onClick={() =>
                      action.run(async () => {
                        await bank(persona, 'deposit_cancel', { reference: item.id });
                        reload();
                      }, 'Deposit request cancelled.')
                    }
                  >
                    Cancel
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Empty>{deposits.loading ? 'Loading deposits…' : 'No deposit requests yet.'}</Empty>
        )}
      </section>
    </>
  );
}

async function decodeQr(file) {
  if (!file?.type.startsWith('image/')) throw new Error('Choose an image of an AP Bank QR code.');
  if (file.size > 12 * 1024 * 1024) throw new Error('Choose an image smaller than 12 MB.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { default: jsQR } = await import('jsqr');
  const qr = jsQR(image.data, image.width, image.height);
  if (!qr) throw new Error('No readable QR code found. Try a clearer image.');
  return qr.data;
}

function PayPanel({ persona, accounts, personal, initialReference, reload, go }) {
  const action = useAction(),
    file = useRef(null),
    [input, setInput] = useState(initialReference ?? ''),
    [payment, setPayment] = useState(null);
  const [attempts, setAttempts] = useState([]),
    [outcome, setOutcome] = useState(null);
  const eligible = accounts.filter((account) => account.status === 'active');
  async function lookup(value) {
    const reference = paymentReference(value);
    if (!reference) throw new Error('Enter a valid AP Bank payment reference.');
    const result = await bank(persona, 'payment_status', { reference });
    setPayment(result.payment);
    setAttempts(result.attempts);
    setOutcome(null);
    setInput(reference);
    return result;
  }
  useEffect(() => {
    if (initialReference) action.run(() => lookup(initialReference));
  }, [initialReference, persona]);
  useEffect(() => {
    if (!payment?.id || payment.status !== 'open' || outcome?.status !== 'approved') return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const status = await bank(persona, 'payment_status', { reference: payment.id });
        if (!active) return;
        setPayment(status.payment);
        setAttempts(status.attempts);
        if (status.payment.status === 'completed') {
          const posted = status.attempts.some((item) => item.status === 'posted');
          setOutcome(
            posted
              ? { status: 'completed' }
              : { status: 'declined', reason: 'This payment was completed by another payer.' },
          );
          reload();
        } else if (['cancelled', 'expired'].includes(status.payment.status))
          setOutcome({ status: 'declined', reason: 'The payment was cancelled or expired.' });
        else if (status.attempts.every((item) => item.status === 'declined'))
          setOutcome({
            status: 'declined',
            reason: status.attempts[0]?.reason || 'The approval was declined.',
          });
      } catch {
        /* Retry status verification while the provider is temporarily unavailable. */
      }
    }, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [payment?.id, payment?.status, outcome?.status, persona]);
  async function approve(event) {
    event.preventDefault();
    const form = fields(event);
    await action.run(async () => {
      const scope = `approval:${payment.id}:${form.account_id}`;
      const attemptId = rememberId(scope);
      const approval = await bank(persona, 'payment_approve', {
        ...form,
        reference: payment.id,
        attempt_id: attemptId,
      });
      if (approval.requiresIntegration) {
        setOutcome({
          status: 'approved',
          reason: 'The merchant integration will submit your approval.',
        });
        return;
      }
      const result = await bank(persona, 'payment_submit', {
        attempt_id: attemptId,
        request_key: rememberId(`submit:${attemptId}`),
      });
      const updated = await bank(persona, 'payment_status', { reference: payment.id });
      setPayment(updated.payment);
      setAttempts(updated.attempts);
      setOutcome(result);
      if (result.status === 'declined') forgetId(scope);
      reload();
    });
  }
  return (
    <>
      <PageTitle
        eyebrow="BANKING"
        title="Scan to pay"
        description="Read a merchant QR, verify the amount, and confirm your payment."
      />
      <div className="detail-grid">
        <section className="panel">
          <PanelTitle title="Find a payment" />
          <button
            className="scan-drop"
            onClick={() => file.current.click()}
            disabled={action.pending}
          >
            <ScanLine size={34} />
            <strong>Scan or upload a QR</strong>
            <span>Take a photo or choose a QR image.</span>
          </button>
          <input
            hidden
            ref={file}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              const image = e.target.files?.[0];
              e.target.value = '';
              if (image) action.run(async () => lookup(await decodeQr(image)));
            }}
          />
          <form
            className="form-stack spaced"
            onSubmit={(e) => {
              e.preventDefault();
              action.run(() => lookup(input));
            }}
          >
            <label>
              Payment reference
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Paste AP Bank reference"
                required
              />
            </label>
            <button className="button secondary" disabled={action.pending}>
              Look up payment <ArrowRight size={16} />
            </button>
          </form>
          <Feedback action={action} />
        </section>
        <section className="panel">
          <PanelTitle title="Review payment" />
          {payment ? (
            <>
              <div className="payment-confirm">
                <span className="eyebrow">PAY TO</span>
                <h3>{payment.recipient}</h3>
                <strong>{money(payment.amount)}</strong>
                <p>{payment.description || 'QR payment'}</p>
                <Status value={payment.status} />
              </div>
              {payment.status === 'open' &&
                eligible.length > 0 &&
                outcome?.status !== 'approved' && (
                  <form className="form-stack" onSubmit={approve}>
                    <AccountOptions accounts={eligible} value={personal?.id} />
                    <button className="button primary" disabled={action.pending}>
                      <ShieldCheck size={17} /> Approve and pay
                    </button>
                  </form>
                )}
              {outcome && (
                <Notice danger={outcome.status === 'declined'}>
                  {outcome.reason ||
                    (outcome.status === 'completed'
                      ? 'Payment completed. Check your activity for the receipt.'
                      : 'Waiting for completion.')}
                </Notice>
              )}
              {attempts.length > 0 && (
                <div className="record-list compact">
                  {attempts.map((a) => (
                    <div className="record" key={a.id}>
                      <div className="record-main">
                        <strong>Attempt #{shortRef(a.id)}</strong>
                        {a.reason && <small>{a.reason}</small>}
                      </div>
                      <Status value={a.status} />
                    </div>
                  ))}
                </div>
              )}
              <div className="payment-review-actions">
                <button
                  className="text-button"
                  disabled={action.pending}
                  onClick={() => action.run(() => lookup(payment.id))}
                >
                  <RotateCcw size={15} /> Check status
                </button>
                {payment.status === 'open' && (
                  <button
                    className="text-button"
                    disabled={action.pending}
                    onClick={() =>
                      go('future', {
                        title: payment.recipient,
                        amount: payment.amount,
                      })
                    }
                  >
                    Try in Future Lab <ArrowRight size={15} />
                  </button>
                )}
              </div>
            </>
          ) : (
            <Empty>Payment details will appear here before you approve.</Empty>
          )}
        </section>
      </div>
    </>
  );
}

function MerchantQr({ payment, close }) {
  const [url, setUrl] = useState(''),
    [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const payload = `apbank:pay:${payment.id}`;
  useEffect(() => {
    let active = true;
    import('qrcode')
      .then(({ default: qr }) =>
        qr.toDataURL(payload, { width: 320, color: { dark: '#102f26', light: '#ffffff' } }),
      )
      .then((image) => {
        if (active) setUrl(image);
      })
      .catch(() => {
        if (active)
          setError('The QR image could not be generated. Copy the payment reference to continue.');
      });
    return () => {
      active = false;
    };
  }, [payload]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
    } catch {
      setError('Clipboard access is unavailable. Use the QR image or copy the reference below.');
    }
  }
  return (
    <Dialog title="Payment QR" close={close}>
      <div className="qr-result">
        {url && (
          <img
            src={url}
            width="200"
            height="200"
            alt={`AP Bank payment QR for ${money(payment.amount)}`}
          />
        )}
        <strong>{money(payment.amount)}</strong>
        <span>{payment.description || payment.recipient}</span>
        <small>Expires {date(payment.expiresAt, { hour: '2-digit', minute: '2-digit' })}</small>
        <button className="button primary" onClick={copy}>
          {copied ? <Check size={16} /> : <Copy size={16} />}{' '}
          {copied ? 'Copied' : 'Copy payment reference'}
        </button>
        {url && (
          <a
            className="button secondary"
            href={url}
            download={`ap-bank-${shortRef(payment.id)}.png`}
          >
            <ArrowDownToLine size={16} /> Download QR
          </a>
        )}
        {error && (
          <>
            <Notice danger>{error}</Notice>
            <label>
              Payment reference
              <input value={payload} readOnly onFocus={(e) => e.target.select()} />
            </label>
          </>
        )}
      </div>
    </Dialog>
  );
}

export function MerchantPanel({ persona, merchant, reload, refresh, onReceipt }) {
  const action = useAction(),
    [qr, setQr] = useState(null),
    [secret, setSecret] = useState(''),
    [integrationOpen, setIntegrationOpen] = useState(false);
  const incoming = useQuery(
    persona,
    'merchant_payments',
    { account_id: merchant?.id },
    refresh,
    Boolean(merchant),
  );
  const applications = useQuery(
    persona,
    'integration',
    { command: 'list' },
    refresh,
    Boolean(merchant && integrationOpen),
  );
  async function open(event) {
    event.preventDefault();
    const form = fields(event);
    await action.run(async () => {
      await bank(persona, 'open_account', { kind: 'merchant', name: form.name });
      reload();
    }, 'Merchant account created.');
  }
  async function create(event) {
    event.preventDefault();
    const form = fields(event);
    await action.run(async () => {
      const key = `merchant-payment:${merchant.id}:${form.amount}:${form.description}`;
      const result = await bank(persona, 'payment_create', {
        ...form,
        account_id: merchant.id,
        reference: rememberId(key),
      });
      forgetId(key);
      setQr(result);
      reload();
    });
  }
  function exportPayments(event) {
    event.preventDefault();
    const form = fields(event);
    action.run(async () => {
      const start_at = form.from ? new Date(`${form.from}T00:00:00+07:00`).toISOString() : null;
      const end_at = form.to
        ? new Date(new Date(`${form.to}T00:00:00+07:00`).getTime() + 86400000).toISOString()
        : null;
      const data = await bank(persona, 'merchant_payments', {
        account_id: merchant.id,
        limit: 5000,
        start_at,
        end_at,
      });
      if (data.length === 5000)
        throw new Error('Select a narrower date range to export every record.');
      exportCsv('ap-bank-payments.csv', [
        ['Payment ID', 'Created (UTC)', 'Amount', 'Currency', 'Status', 'Transaction ID'],
        ...data.map((p) => [p.id, p.createdAt, p.amount, p.currency, p.status, p.journalId]),
      ]);
    }, 'Payment records exported.');
  }
  return (
    <>
      <PageTitle
        eyebrow="WORKSPACE"
        title="Merchant"
        description="Create payment QRs and verify funds received."
      />
      <Feedback action={action} />
      {!merchant ? (
        <section className="panel narrow">
          <PanelTitle title="Open a merchant account" />
          <form className="form-stack" onSubmit={open}>
            <label>
              Business name
              <input name="name" required minLength={2} maxLength={80} />
            </label>
            <button className="button primary" disabled={action.pending}>
              <Store size={17} /> Open merchant account
            </button>
          </form>
        </section>
      ) : (
        <>
          <div className="detail-grid">
            <section className="panel">
              <PanelTitle
                title="Create a payment QR"
                description={`${merchant.name} · ${merchant.number}`}
              />
              <form className="form-stack" onSubmit={create}>
                <Amount />
                <label>
                  Payment description
                  <input
                    name="description"
                    maxLength={100}
                    placeholder="Order or sale description"
                  />
                </label>
                <button className="button primary" disabled={action.pending}>
                  <QrCode size={17} /> Generate QR
                </button>
              </form>
            </section>
            <section className="panel">
              <PanelTitle
                title="Export payment records"
                description="Dates use Vietnam time (UTC+7)."
              />
              <form className="form-stack" onSubmit={exportPayments}>
                <div className="form-row">
                  <label>
                    From
                    <input name="from" type="date" />
                  </label>
                  <label>
                    Through
                    <input name="to" type="date" />
                  </label>
                </div>
                <button className="button secondary" disabled={action.pending}>
                  <ArrowDownToLine size={16} /> Download CSV
                </button>
              </form>
            </section>
          </div>
          <section className="panel spaced">
            <PanelTitle title="Incoming payments">
              <button className="text-button" onClick={reload}>
                <RotateCcw size={15} /> Refresh
              </button>
            </PanelTitle>
            <Feedback query={incoming} />
            {incoming.data?.length ? (
              <div className="record-list">
                {incoming.data.map((item) => (
                  <div className="record" key={item.id}>
                    <span className="movement-icon in">
                      <QrCode size={17} />
                    </span>
                    <div className="record-main">
                      <strong>{item.description || 'QR payment'}</strong>
                      <small>
                        #{shortRef(item.id)} · {date(item.createdAt)}
                      </small>
                    </div>
                    <strong>{money(item.amount)}</strong>
                    <Status value={item.status} />
                    {item.status === 'open' && (
                      <button className="text-button" onClick={() => setQr(item)}>
                        View QR
                      </button>
                    )}
                    {item.journalId && (
                      <button
                        className="text-button"
                        onClick={() => onReceipt({ id: item.journalId, accountId: merchant.id })}
                      >
                        Receipt
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <Empty>
                {incoming.loading
                  ? 'Loading payments…'
                  : 'Create a QR to receive your first payment.'}
              </Empty>
            )}
          </section>
          <section className="panel spaced">
            <PanelTitle
              title="Payment integrations"
              description="Register an application to request scoped API access."
            >
              <button
                className="button secondary"
                onClick={() => setIntegrationOpen((value) => !value)}
              >
                <KeyRound size={16} />
                {integrationOpen ? 'Close' : 'Manage'}
              </button>
            </PanelTitle>
            {integrationOpen && (
              <>
                <form
                  className="form-stack inline"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = fields(e);
                    action.run(async () => {
                      await bank(persona, 'integration', {
                        command: 'register',
                        account_id: merchant.id,
                        label: data.label,
                      });
                      reload();
                    }, 'Integration submitted for approval.');
                  }}
                >
                  <label>
                    Application name
                    <input name="label" required minLength={2} maxLength={80} />
                  </label>
                  <button className="button primary" disabled={action.pending}>
                    Register application
                  </button>
                </form>
                <Feedback query={applications} />
                {applications.data?.map((app) => (
                  <IntegrationRow
                    key={app.id}
                    app={app}
                    persona={persona}
                    refresh={refresh}
                    reload={reload}
                    setSecret={setSecret}
                  />
                ))}
              </>
            )}
          </section>
        </>
      )}
      {qr && <MerchantQr payment={qr} close={() => setQr(null)} />}
      {secret && (
        <Dialog title="New integration credential" close={() => setSecret('')}>
          <p className="muted">Copy this key now. It will only be shown once.</p>
          <textarea readOnly value={secret} rows="3" className="key-output" />
          <button className="button primary" onClick={() => navigator.clipboard.writeText(secret)}>
            <Copy size={16} /> Copy key
          </button>
        </Dialog>
      )}
    </>
  );
}

function IntegrationRow({ app, persona, refresh, reload, setSecret }) {
  const [expanded, setExpanded] = useState(false),
    action = useAction();
  const keys = useQuery(
    persona,
    'integration',
    { command: 'key_list', app_id: app.id },
    refresh,
    expanded,
  );
  return (
    <div className="integration-row">
      <div className="record">
        <div className="record-main">
          <strong>{app.label}</strong>
          <small>#{shortRef(app.id)}</small>
        </div>
        <Status value={app.status} />
        {app.status === 'active' && (
          <>
            <button className="text-button" onClick={() => setExpanded(!expanded)}>
              Keys
            </button>
            <button
              className="text-button"
              disabled={action.pending}
              onClick={() =>
                action.run(async () => {
                  const key = await bank(persona, 'integration', {
                    command: 'issue',
                    app_id: app.id,
                  });
                  setSecret(key.key);
                  reload();
                })
              }
            >
              Issue key
            </button>
          </>
        )}
      </div>
      <Feedback action={action} query={keys} />
      {expanded &&
        keys.data?.map((key) => (
          <div className="record nested" key={key.id}>
            <span>Credential #{shortRef(key.id)}</span>
            <Status value={key.revoked_at ? 'revoked' : 'active'} />
            {!key.revoked_at && (
              <button
                className="text-button"
                disabled={action.pending}
                onClick={() =>
                  action.run(async () => {
                    await bank(persona, 'integration', {
                      command: 'revoke',
                      app_id: app.id,
                      key_id: key.id,
                    });
                    reload();
                  })
                }
              >
                Revoke
              </button>
            )}
          </div>
        ))}
    </div>
  );
}

const staffTabs = {
  deposits: 'Cash desk',
  accounts: 'Accounts',
  transactions: 'Transactions',
  reports: 'Cases',
  controls: 'Controls',
};
export function OperationsPanel({ persona, refresh, reload, staffRole }) {
  const [tab, setTab] = useState('deposits'),
    [review, setReview] = useState(null);
  const [search, setSearch] = useState({});
  const action = useAction();
  const points = useQuery(
    persona,
    'staff_cash_points',
    {},
    refresh,
    tab === 'deposits' || tab === 'controls',
  );
  const deposits = useQuery(persona, 'staff_deposits', {}, refresh, tab === 'deposits');
  const accounts = useQuery(
    persona,
    'staff_accounts',
    {},
    refresh,
    tab === 'accounts' || tab === 'transactions',
  );
  const transactions = useQuery(
    persona,
    'staff_transactions',
    search,
    refresh,
    tab === 'transactions',
  );
  const reports = useQuery(persona, 'staff_reports', {}, refresh, tab === 'reports');
  const controls = useQuery(
    persona,
    'staff_controls',
    {},
    refresh,
    tab === 'controls' && staffRole !== 'teller',
  );
  const audit = useQuery(
    persona,
    'staff_audit',
    {},
    refresh,
    tab === 'controls' && staffRole !== 'teller',
  );
  const integrations = useQuery(
    persona,
    'integration',
    { command: 'list' },
    refresh,
    tab === 'controls' && staffRole === 'owner',
  );
  const [reconcile, setReconcile] = useState(null);
  const staffCommand = (command, data, message) =>
    action.run(async () => {
      const result = await bank(persona, command, data);
      reload();
      return result;
    }, message);
  return (
    <>
      <PageTitle
        eyebrow="BANK OPERATIONS"
        title="Operations"
        description="Manage cash custody, reconcile balances, and review bank activity."
      />
      <div className="segmented ops-tabs" aria-label="Operations tabs">
        {Object.entries(staffTabs)
          .filter(([id]) => staffRole !== 'teller' || id === 'deposits')
          .map(([id, label]) => (
            <button key={id} className={tab === id ? 'selected' : ''} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
      </div>
      <Feedback action={action} />
      {tab === 'deposits' && (
        <>
          <section className="panel">
            <PanelTitle title="Cash sessions" />
            <Feedback query={points} />
            {points.data?.length ? (
              points.data.map((point) => (
                <div className="record" key={point.id}>
                  <div className="record-main">
                    <strong>{point.name}</strong>
                    <small>
                      {point.expected != null
                        ? `Book cash ${money(point.expected)} · Unposted ${money(point.unposted)}`
                        : 'Available cash point'}
                    </small>
                  </div>
                  <Status value={point.state} />
                  {staffRole !== 'teller' && point.state === 'open' && (
                    <button
                      className="text-button"
                      disabled={action.pending}
                      onClick={() =>
                        staffCommand(
                          'staff_session',
                          { point_id: point.id, action: 'freeze' },
                          'Cash intake paused for counting.',
                        )
                      }
                    >
                      Start closing
                    </button>
                  )}
                  {staffRole !== 'teller' && point.state === 'closing' && (
                    <>
                      <button
                        className="text-button"
                        onClick={() => setReview({ kind: 'close', point })}
                      >
                        Record count
                      </button>
                      <button
                        className="text-button"
                        onClick={() =>
                          staffCommand(
                            'staff_session',
                            { point_id: point.id, action: 'resume' },
                            'Cash intake resumed.',
                          )
                        }
                      >
                        Resume
                      </button>
                    </>
                  )}
                  {staffRole !== 'teller' && point.state === 'closed' && (
                    <button
                      className="text-button"
                      onClick={() =>
                        staffCommand(
                          'staff_session',
                          { point_id: point.id, action: 'open' },
                          'Cash session opened.',
                        )
                      }
                    >
                      Open session
                    </button>
                  )}
                </div>
              ))
            ) : (
              <Empty>No assigned cash points.</Empty>
            )}
          </section>
          <section className="panel spaced">
            <PanelTitle
              title="Deposit queue"
              description="Record counted cash first, then post the credit."
            >
              <button className="text-button" onClick={reload}>
                <RotateCcw size={15} /> Refresh
              </button>
            </PanelTitle>
            <Feedback query={deposits} />
            {deposits.data?.length ? (
              deposits.data.map((item) => (
                <div className="record" key={item.id}>
                  <div className="record-main">
                    <strong>{money(item.amount ?? item.declared)}</strong>
                    <small>
                      #{shortRef(item.id)} · {item.point ?? 'Awaiting cash point'}
                      {item.reason ? ` · ${item.reason}` : ''}
                    </small>
                  </div>
                  <Status value={item.status} />
                  {['requested', 'cancelled'].includes(item.status) &&
                    (points.data ?? []).length > 0 &&
                    (staffRole !== 'teller' || item.status === 'requested') && (
                      <button
                        className="button secondary"
                        onClick={() => setReview({ kind: 'accept', item })}
                      >
                        Record cash
                      </button>
                    )}
                  {['accepted', 'review'].includes(item.status) &&
                    (item.status !== 'review' || staffRole !== 'teller') && (
                      <button
                        className="button primary"
                        disabled={action.pending}
                        onClick={() => staffCommand('staff_cash_post', { reference: item.id })}
                      >
                        Post credit
                      </button>
                    )}
                  {staffRole !== 'teller' && ['accepted', 'review'].includes(item.status) && (
                    <button
                      className="text-button"
                      onClick={() => setReview({ kind: 'return', item })}
                    >
                      Return cash
                    </button>
                  )}
                </div>
              ))
            ) : (
              <Empty>No requests waiting.</Empty>
            )}
          </section>
        </>
      )}
      {tab === 'accounts' && (
        <section className="panel">
          <PanelTitle title="Bank accounts">
            <button className="button secondary" onClick={() => setReview({ kind: 'provision' })}>
              <Plus size={16} /> Provision test account
            </button>
          </PanelTitle>
          <Feedback query={accounts} />
          {accounts.data?.map((account) => (
            <div className="record" key={account.id}>
              <div className="record-main">
                <strong>{account.name}</strong>
                <small>
                  {account.kind} · {account.number}
                </small>
              </div>
              <strong>{money(account.balance)}</strong>
              <Status value={account.status} />
              <button
                className="text-button"
                disabled={action.pending}
                onClick={() =>
                  staffCommand(
                    'staff_account_status',
                    {
                      account_id: account.id,
                      status: account.status === 'active' ? 'suspended' : 'active',
                    },
                    'Account status updated.',
                  )
                }
              >
                {account.status === 'active' ? 'Suspend' : 'Reactivate'}
              </button>
              {(staffRole === 'owner' || account.demoEligible) && (
                <button
                  className="text-button"
                  onClick={() =>
                    setReview({ kind: 'fund', account, allowCorrection: staffRole === 'owner' })
                  }
                >
                  Record funding
                </button>
              )}
            </div>
          ))}
        </section>
      )}
      {tab === 'transactions' && (
        <section className="panel">
          <PanelTitle
            title="Search posted transactions"
            description="Find a posting by its transaction or originating reference."
          />
          <form
            className="form-stack inline"
            onSubmit={(event) => {
              event.preventDefault();
              const form = fields(event);
              const start_at = form.from
                ? new Date(`${form.from}T00:00:00+07:00`).toISOString()
                : null;
              const end_at = form.through
                ? new Date(
                    new Date(`${form.through}T00:00:00+07:00`).getTime() + 86400000,
                  ).toISOString()
                : null;
              setSearch({
                account_id: form.account_id || null,
                reference: form.reference.trim() || null,
                start_at,
                end_at,
              });
            }}
          >
            <label>
              Account
              <select name="account_id">
                <option value="">All accounts</option>
                {accounts.data?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.number}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Bank reference
              <input name="reference" placeholder="Optional UUID" />
            </label>
            <label>
              From (Vietnam time)
              <input name="from" type="date" />
            </label>
            <label>
              Through (Vietnam time)
              <input name="through" type="date" />
            </label>
            <button className="button secondary">Search</button>
          </form>
          <Feedback query={transactions} />
          {transactions.data?.length ? (
            transactions.data.map((item) => (
              <div className="record" key={item.id}>
                <div className="record-main">
                  <strong>
                    {item.kind} · #{shortRef(item.id)}
                  </strong>
                  <small>
                    {date(item.postedAt)} · {item.reference}
                    {item.reason ? ` · ${item.reason}` : ''}
                  </small>
                </div>
                <strong>{money(item.amount)}</strong>
                <Status value="posted" />
              </div>
            ))
          ) : (
            <Empty>{transactions.loading ? 'Searching…' : 'No matching postings.'}</Empty>
          )}
        </section>
      )}
      {tab === 'reports' && (
        <section className="panel">
          <PanelTitle title="Investigation cases" />
          <Feedback query={reports} />
          {reports.data?.length ? (
            reports.data.map((item) => (
              <div className="record" key={item.id}>
                <div className="record-main">
                  <strong>{item.description}</strong>
                  <small>
                    #{shortRef(item.id)}
                    {item.reference ? ` · Bank ref ${shortRef(item.reference)}` : ''}
                  </small>
                </div>
                <Status value={item.status} />
                {item.status !== 'resolved' && (
                  <button
                    className="text-button"
                    onClick={() => setReview({ kind: 'resolve', item })}
                  >
                    Resolve
                  </button>
                )}
              </div>
            ))
          ) : (
            <Empty>No customer reports.</Empty>
          )}
        </section>
      )}
      {tab === 'controls' && (
        <>
          <div className="detail-grid">
            <section className="panel">
              <PanelTitle
                title="Ledger verification"
                description="Compare posted entries against current balances."
              />
              <button
                className="button secondary"
                disabled={action.pending}
                onClick={async () =>
                  setReconcile(await action.run(() => bank(persona, 'staff_reconcile')))
                }
              >
                Run reconciliation
              </button>
              {reconcile && (
                <Notice danger={reconcile.differences.length > 0}>
                  {reconcile.checked} ledger accounts checked · {reconcile.differences.length}{' '}
                  differences
                </Notice>
              )}
            </section>
            <section className="panel">
              <PanelTitle
                title="Posting controls"
                description={`Approval revision ${controls.data?.approval_revision ?? '—'}`}
              />
              <Feedback query={controls} />
              {staffRole === 'owner' && controls.data && (
                <div className="button-stack">
                  <button
                    className="button secondary"
                    disabled={action.pending}
                    onClick={() =>
                      staffCommand(
                        'staff_set_controls',
                        { payment_paused: !controls.data.payment_paused },
                        'Payment control updated.',
                      )
                    }
                  >
                    {controls.data.payment_paused
                      ? 'Resume QR submissions'
                      : 'Pause QR submissions'}
                  </button>
                  <button
                    className="button secondary"
                    disabled={action.pending}
                    onClick={() =>
                      staffCommand(
                        'staff_set_controls',
                        { deposit_paused: !controls.data.deposit_paused },
                        'Cash intake control updated.',
                      )
                    }
                  >
                    {controls.data.deposit_paused ? 'Resume cash intake' : 'Pause new cash intake'}
                  </button>
                  <button className="text-button" onClick={() => setReview({ kind: 'invalidate' })}>
                    Require fresh approvals
                  </button>
                </div>
              )}
            </section>
          </div>
          {staffRole === 'owner' && (
            <>
              <section className="panel spaced">
                <PanelTitle title="Integration approvals" />
                {integrations.data?.length ? (
                  integrations.data.map((item) => (
                    <div className="record" key={item.id}>
                      <div className="record-main">
                        <strong>{item.label}</strong>
                        <small>#{shortRef(item.id)}</small>
                      </div>
                      <Status value={item.status} />
                      {item.status !== 'revoked' && (
                        <button
                          className="button secondary"
                          disabled={action.pending}
                          onClick={() =>
                            staffCommand(
                              'integration',
                              {
                                command: item.status === 'pending' ? 'approve' : 'disable',
                                app_id: item.id,
                              },
                              'Integration updated.',
                            )
                          }
                        >
                          {item.status === 'pending' ? 'Approve' : 'Revoke'}
                        </button>
                      )}
                    </div>
                  ))
                ) : (
                  <Empty>No applications registered.</Empty>
                )}
              </section>
              <section className="panel spaced">
                <PanelTitle
                  title="Staff access"
                  description="Use a verified AP Bank user ID. Teller access also requires a cash-point assignment."
                />
                <form
                  className="form-stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = fields(e);
                    action.run(async () => {
                      await bank(persona, 'staff_set_role', {
                        user_id: f.user_id,
                        role: f.role,
                        enabled: f.enabled === 'yes',
                      });
                      if (f.role === 'teller' && f.enabled === 'yes' && f.point_id)
                        await bank(persona, 'staff_assign_teller', {
                          user_id: f.user_id,
                          point_id: f.point_id,
                          enabled: true,
                        });
                      reload();
                    }, 'Staff access updated.');
                  }}
                >
                  <label>
                    Verified user ID
                    <input
                      name="user_id"
                      required
                      placeholder="UUID from the user’s support page"
                    />
                  </label>
                  <div className="form-row">
                    <label>
                      Role
                      <select name="role">
                        <option value="teller">Teller</option>
                        <option value="operator">Operator</option>
                      </select>
                    </label>
                    <label>
                      Access
                      <select name="enabled">
                        <option value="yes">Enable</option>
                        <option value="no">Revoke</option>
                      </select>
                    </label>
                  </div>
                  <label>
                    Cash point for teller
                    <select name="point_id">
                      <option value="">Choose a cash point</option>
                      {points.data?.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="button primary" disabled={action.pending}>
                    Save staff access
                  </button>
                </form>
              </section>
            </>
          )}
          <section className="panel spaced">
            <PanelTitle title="Audit trail" />
            <Feedback query={audit} />
            {audit.data?.slice(0, 12).map((event) => (
              <div className="record" key={event.id}>
                <div className="record-main">
                  <strong>{event.action.replaceAll('.', ' · ')}</strong>
                  <small>
                    #{shortRef(event.subject)} · {date(event.occurred_at)}
                  </small>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
      {review && (
        <StaffDialog
          review={review}
          points={points.data ?? []}
          action={action}
          command={staffCommand}
          close={() => setReview(null)}
        />
      )}
    </>
  );
}

function StaffDialog({ review, points, action, command, close }) {
  const titles = {
    accept: 'Record accepted cash',
    close: 'Record closing cash',
    return: 'Record cash return',
    fund: review.allowCorrection ? 'Record funding or correction' : 'Fund test account',
    provision: 'Provision test account',
    resolve: 'Resolve case',
    invalidate: 'Require new payment approval',
  };
  async function submit(event) {
    event.preventDefault();
    const f = fields(event);
    let result;
    switch (review.kind) {
      case 'accept':
        result = await command(
          'staff_cash_accept',
          { ...f, reference: review.item.id, review: f.review === 'on' },
          'Cash custody recorded.',
        );
        break;
      case 'close':
        result = await command(
          'staff_session',
          { ...f, action: 'close', point_id: review.point.id },
          'Cash session closed.',
        );
        break;
      case 'return':
        result = await command(
          'staff_cash_return',
          { ...f, reference: review.item.id },
          'Cash return recorded.',
        );
        break;
      case 'resolve':
        result = await command(
          'staff_report_status',
          { ...f, reference: review.item.id, status: 'resolved' },
          'Case resolved.',
        );
        break;
      case 'invalidate':
        result = await command(
          'staff_set_controls',
          { invalidate: true },
          'Pending approvals now require renewal.',
        );
        break;
      case 'provision':
        result = await command(
          'staff_open_test_account',
          { ...f, user_id: f.user_id.trim() },
          'Test account provisioned.',
        );
        break;
      case 'fund': {
        const direction = f.direction ?? 'increase';
        const scope = `staff-fund:${review.account.id}:${direction}:${f.amount}:${f.reason}:${f.original ?? ''}`;
        result = await command(
          'staff_fund',
          {
            ...f,
            direction,
            account_id: review.account.id,
            reference: rememberId(scope),
            original: f.original || null,
          },
          'Journal posting recorded.',
        );
        if (result) forgetId(scope);
        break;
      }
    }
    if (result) close();
  }
  return (
    <Dialog title={titles[review.kind]} close={close}>
      <form className="form-stack" onSubmit={submit}>
        {review.kind === 'accept' && (
          <>
            <label>
              Cash point
              <select name="point_id" required>
                {points.map((point) => (
                  <option key={point.id} value={point.id}>
                    {point.name} · {point.state}
                  </option>
                ))}
              </select>
            </label>
            <Amount label="Verified cash amount (VND)" defaultValue={review.item.declared} />
            <label>
              Custody evidence reference
              <input
                name="evidence"
                placeholder="Teller slip or cash count ID"
                required
                minLength={3}
                maxLength={160}
              />
            </label>
            <label className="check-label">
              <input
                name="review"
                type="checkbox"
                defaultChecked={review.item.status === 'cancelled'}
              />{' '}
              Route retained cash to operator review
            </label>
          </>
        )}
        {review.kind === 'close' && (
          <>
            <Amount name="total" label="Counted cash (VND)" allowZero />
            <label>
              Discrepancy notes
              <textarea name="reason" rows="3" placeholder="Required if the count differs" />
            </label>
          </>
        )}
        {['return', 'resolve', 'fund'].includes(review.kind) && (
          <label>
            {review.kind === 'resolve' ? 'Resolution' : 'Reason'}
            <textarea name="reason" rows="3" required minLength={3} maxLength={2000} />
          </label>
        )}
        {review.kind === 'provision' && (
          <>
            <label>
              Verified test user ID
              <input name="user_id" required placeholder="UUID from the test user’s Support page" />
            </label>
            <label>
              Account type
              <select name="kind">
                <option value="personal">Personal</option>
                <option value="merchant">Merchant</option>
              </select>
            </label>
            <label>
              Account holder or business name
              <input name="name" required minLength={2} maxLength={80} />
            </label>
          </>
        )}
        {review.kind === 'fund' && (
          <>
            {review.allowCorrection && (
              <label>
                Posting direction
                <select name="direction">
                  <option value="increase">Increase balance</option>
                  <option value="decrease">Decrease balance by correction</option>
                </select>
              </label>
            )}
            <Amount />
            {review.allowCorrection && (
              <label>
                Original transaction reference for a correction
                <input name="original" placeholder="Optional for demo funding" />
              </label>
            )}
          </>
        )}
        {review.kind === 'invalidate' && (
          <p className="muted">
            Existing unposted QR approvals will require a new approval. Posted payments retain their
            receipts.
          </p>
        )}
        <Feedback action={action} />
        <button className="button primary" disabled={action.pending}>
          Confirm <ArrowRight size={16} />
        </button>
      </form>
    </Dialog>
  );
}

export function SupportPanel({ persona, refresh, reload, userId }) {
  const action = useAction(),
    reports = useQuery(persona, 'reports', {}, refresh);
  return (
    <>
      <PageTitle
        eyebrow="WORKSPACE"
        title="Support"
        description="Report a payment or deposit issue and follow its resolution."
      />
      <div className="detail-grid">
        <section className="panel">
          <PanelTitle title="Open a report" />
          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget,
                data = fields(event);
              action.run(async () => {
                await bank(persona, 'report_create', {
                  reference: data.reference || null,
                  description: data.description,
                });
                form.reset();
                reload();
              }, 'Your report was submitted.');
            }}
          >
            <label>
              Payment or deposit reference
              <input name="reference" placeholder="Optional bank reference" />
            </label>
            <label>
              What happened?
              <textarea
                name="description"
                required
                minLength={5}
                maxLength={2000}
                rows="5"
                placeholder="Include the amount and approximate time if you have them."
              />
            </label>
            <button className="button primary" disabled={action.pending}>
              Submit report
            </button>
            <Feedback action={action} />
          </form>
        </section>
        <section className="panel">
          <PanelTitle
            title="Your user ID"
            description="Share this ID with your bank administrator when they need to assign staff access."
          />
          <div className="reference-box">
            <strong>{userId}</strong>
            <button
              className="button secondary"
              onClick={() =>
                action.run(() => navigator.clipboard.writeText(userId), 'User ID copied.')
              }
            >
              <Copy size={15} /> Copy user ID
            </button>
          </div>
        </section>
      </div>
      <section className="panel spaced">
        <PanelTitle title="Your reports" />
        <Feedback query={reports} />
        {reports.data?.length ? (
          reports.data.map((item) => (
            <div className="record" key={item.id}>
              <div className="record-main">
                <strong>{item.description}</strong>
                <small>
                  #{shortRef(item.id)} · {date(item.created_at)}
                  {item.resolution ? ` · ${item.resolution}` : ''}
                </small>
              </div>
              <Status value={item.status} />
            </div>
          ))
        ) : (
          <Empty>No reports yet.</Empty>
        )}
      </section>
    </>
  );
}
