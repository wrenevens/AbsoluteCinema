import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  History,
  Landmark,
  Plus,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import { bank, forgetId, money, rememberId } from './api.js';
import { Dialog, Notice, PageTitle, useQuery } from './ui.jsx';
import './future.css';

const calendarDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const futureDate = (value) => calendarDate.format(new Date(value));
const shiftDate = (value, days) =>
  new Date(new Date(value).getTime() + days * 86400000).toISOString().slice(0, 10);
const startToday = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const fields = (event) => Object.fromEntries(new FormData(event.currentTarget));
const tabs = [
  ['overview', 'Overview', Sparkles],
  ['save', 'Save', Target],
  ['borrow', 'Borrow', Landmark],
  ['calendar', 'Calendar', CalendarDays],
  ['activity', 'Timeline', History],
];
const templates = {
  student: {
    title: 'Student life',
    balance: '3000000',
    description: 'Plan around payday and rent while you save for a laptop.',
  },
  merchant: {
    title: 'First shop',
    balance: '5000000',
    description: 'Track weekly sales, stock costs and an equipment goal.',
  },
  blank: {
    title: 'Custom scenario',
    balance: '3000000',
    description: 'Start with a balance and build your own calendar.',
  },
};
const movements = {
  opening: 'Opening balance',
  purchase: 'Purchase',
  round_up: 'Round-up saved',
  savings_deposit: 'Savings deposit',
  savings_withdraw: 'Savings withdrawal',
  savings_interest: 'Savings interest',
  goal_saved: 'Goal contribution',
  goal_released: 'Goal withdrawal',
  term_opened: 'Term deposit opened',
  term_matured: 'Term deposit matured',
  term_closed_early: 'Term deposit released',
  income: 'Payday',
  sale: 'Sale',
  payday_saved: 'Payday transfer',
  sale_reserve: 'Sales reserve',
  bill_paid: 'Bill paid',
  bill_missed: 'Missed bill',
  loan_received: 'Loan paid out',
  installment_paid: 'Installment paid',
  installment_due: 'Installment due',
};

function Button({ children, onClick, disabled = false, primary = false }) {
  return (
    <button
      type="button"
      className={`button ${primary ? 'primary' : 'secondary'}`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

function Header({ title, description, children }) {
  return (
    <div className="section-head future-card-head">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}

function MoneyInput({ label = 'Amount (VND)', value, zero = false }) {
  return (
    <label>
      {label}
      <input
        name="amount"
        defaultValue={value}
        inputMode="numeric"
        required
        pattern={zero ? '0|[1-9][0-9]{0,11}' : '[1-9][0-9]{0,11}'}
        title="Enter whole VND without separators"
      />
    </label>
  );
}

function NameInput({ label = 'Name', value }) {
  return (
    <label>
      {label}
      <input name="title" defaultValue={value} minLength={2} maxLength={60} required />
    </label>
  );
}

export function FuturePanel({ persona, userId, purchase }) {
  const [selected, setSelected] = useState('');
  const [tab, setTab] = useState('overview');
  const [dialog, setDialog] = useState(null);
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(null);
  const locked = useRef(false);
  const offer = useRef(false);
  const roster = useQuery(persona, 'future_list', {}, revision);
  const workspace = useQuery(
    persona,
    'future_get',
    { scenario_id: selected },
    revision,
    Boolean(selected),
  );
  const scenario = workspace.data?.id === selected ? workspace.data : null;

  useEffect(() => {
    if (!selected && roster.data?.length) setSelected(roster.data[0].id);
  }, [selected, roster.data]);
  useEffect(() => {
    if (purchase && scenario && !offer.current) {
      offer.current = true;
      setDialog({ kind: 'purchase', prefill: purchase });
    }
  }, [purchase, scenario]);

  async function act(command, input, message, close = true) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setNotice(null);
    const scope = `future:${userId}:${command === 'create' ? 'new' : selected}:${command}:${JSON.stringify(input)}`;
    try {
      const request_id = rememberId(scope);
      const data = await bank(persona, `future_${command}`, {
        ...input,
        request_id,
        ...(command === 'create' ? {} : { scenario_id: selected }),
      });
      forgetId(scope);
      setSelected(data.id);
      setRevision((value) => value + 1);
      setNotice({ message });
      if (close) setDialog(null);
      return data;
    } catch (error) {
      setNotice({ message: error.message, error: true });
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  function open(kind, data = {}) {
    setNotice(null);
    setDialog({ kind, ...data });
  }

  return (
    <div className="future-lab">
      <PageTitle
        title="Future Lab"
        description="Try a financial decision and see how it affects the months ahead."
      >
        {scenario && (
          <Button onClick={() => open('create', { preset: 'blank' })} disabled={pending}>
            <Plus size={17} /> New scenario
          </Button>
        )}
      </PageTitle>
      {roster.error && <Notice danger>{roster.error}</Notice>}
      {notice && !dialog && <Notice danger={notice.error}>{notice.message}</Notice>}
      {!selected && roster.loading && (
        <div className="panel muted" role="status">
          Loading scenarios…
        </div>
      )}
      {!selected && !roster.loading && !roster.error && (
        <section className="future-welcome">
          <div className="future-lead">
            <Sparkles size={27} />
            <h2>Choose a scenario</h2>
            <p>Each scenario has its own clock, wallet and simulated VND.</p>
          </div>
          <div className="future-templates">
            {Object.entries(templates).map(([key, item]) => (
              <button
                type="button"
                key={key}
                className="future-template"
                onClick={() => open('create', { preset: key })}
              >
                <strong>{item.title}</strong>
                <span>{item.description}</span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      )}
      {selected && workspace.error && <Notice danger>{workspace.error}</Notice>}
      {selected && !scenario && !workspace.error && (
        <div className="panel muted" role="status">
          Opening scenario…
        </div>
      )}
      {scenario && (
        <>
          <div className="future-hero">
            <div className="future-hero-account">
              <label>
                Scenario
                <select
                  aria-label="Scenario"
                  value={selected}
                  disabled={pending}
                  onChange={(event) => {
                    setSelected(event.target.value);
                    setNotice(null);
                  }}
                >
                  {roster.data?.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <span>Wallet</span>
                <strong>{money(scenario.wallet)}</strong>
              </div>
            </div>
            <div className="future-clock">
              <div>
                <Clock3 size={19} />
                <span>Simulation date</span>
              </div>
              <strong>{futureDate(scenario.date)}</strong>
              <div className="future-advance">
                {[7, 30, 90].map((days) => (
                  <Button
                    key={days}
                    onClick={() =>
                      act('advance', { days }, `Advanced ${days} simulated days.`, false)
                    }
                    disabled={pending}
                  >
                    +{days} days
                  </Button>
                ))}
              </div>
            </div>
          </div>
          <nav className="future-tabs" aria-label="Future Lab navigation">
            {tabs.map(([id, title, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={tab === id ? 'page' : undefined}
              >
                <Icon size={17} />
                {title}
              </button>
            ))}
          </nav>
          {tab === 'overview' && <FutureOverview scenario={scenario} open={open} setTab={setTab} />}
          {tab === 'save' && <Savings scenario={scenario} open={open} />}
          {tab === 'borrow' && (
            <Loans scenario={scenario} open={open} act={act} pending={pending} />
          )}
          {tab === 'calendar' && <Calendar scenario={scenario} open={open} />}
          {tab === 'activity' && <Timeline events={scenario.events} />}
        </>
      )}
      {dialog && (
        <FutureDialog
          key={dialog.kind}
          dialog={dialog}
          scenario={scenario}
          persona={persona}
          notice={notice}
          pending={pending}
          act={act}
          close={() => {
            if (!pending) {
              setDialog(null);
              setNotice(null);
            }
          }}
        />
      )}
    </div>
  );
}

function FutureOverview({ scenario, open, setTab }) {
  const locked = scenario.terms
    .filter((term) => term.status === 'active')
    .reduce((sum, term) => sum + BigInt(term.principal), 0n);
  const debt = scenario.loans.reduce((sum, loan) => sum + BigInt(loan.remaining), 0n);
  const alerts = scenario.loans.flatMap((loan) =>
    loan.installments
      .filter((item) => item.late && !item.paid)
      .map((item) => ({ ...item, title: loan.title })),
  );
  const next = scenario.schedule.slice(0, 4);
  return (
    <>
      <div className="future-stats">
        <div>
          <span>Savings</span>
          <strong>{money(scenario.savings)}</strong>
        </div>
        <div>
          <span>Locked in term deposits</span>
          <strong>{money(locked)}</strong>
        </div>
        <div>
          <span>Loan payments remaining</span>
          <strong>{money(debt)}</strong>
        </div>
      </div>
      {alerts.length > 0 && (
        <div className="future-alert">
          <p>
            {alerts.length} unpaid {alerts.length === 1 ? 'installment' : 'installments'} due. Next
            up is {alerts[0].title} for {money(alerts[0].amount)}.
          </p>
          <Button onClick={() => setTab('borrow')}>Review repayments</Button>
        </div>
      )}
      <div className="future-grid">
        <section className="panel">
          <Header title="Next on your calendar">
            <Button onClick={() => setTab('calendar')}>
              Calendar <ArrowRight size={15} />
            </Button>
          </Header>
          {next.length ? (
            <ScheduledRows items={next} />
          ) : (
            <p className="future-empty">Add a payday, sale or bill to plan your cash flow.</p>
          )}
        </section>
        <section className="panel">
          <Header title="Try a spending decision" />
          <p className="future-empty">
            Record a simulated purchase to see the wallet change and any savings round-up.
          </p>
          <Button onClick={() => open('purchase')} primary>
            <Wallet size={17} /> Record a purchase
          </Button>
        </section>
      </div>
      {scenario.goals.length > 0 && (
        <section className="panel spaced">
          <Header title="Your goals">
            <Button onClick={() => setTab('save')}>
              Savings <ArrowRight size={15} />
            </Button>
          </Header>
          <div className="future-goals">
            {scenario.goals.map((goal) => (
              <Goal key={goal.id} goal={goal} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function Goal({ goal, action }) {
  const progress = Math.min(100, Number((BigInt(goal.saved) * 100n) / BigInt(goal.target)));
  return (
    <div className="future-goal">
      <div>
        <h3>{goal.title}</h3>
        <small>Target {futureDate(goal.date)}</small>
      </div>
      <progress value={progress} max="100" aria-label={`${goal.title} progress`} />
      <div>
        <strong>{money(goal.saved)}</strong>
        <small>of {money(goal.target)}</small>
      </div>
      {action}
    </div>
  );
}

function Savings({ scenario, open }) {
  const termStatus = { active: 'Locked', matured: 'Matured', closed_early: 'Released early' };
  return (
    <>
      <div className="future-grid">
        <section className="panel">
          <Header title="Savings account" />
          <strong className="future-total">{money(scenario.savings)}</strong>
          <p className="future-empty">
            3.60% simulated annual interest. Next credit {futureDate(scenario.nextInterest)}.
          </p>
          <Button onClick={() => open('savings')} primary>
            <ArrowDownLeft size={17} /> Transfer savings
          </Button>
        </section>
        <section className="panel">
          <Header
            title="Automatic saving"
            description="Move a share of payday or sales to savings and round up purchases."
          />
          <div className="future-rule-values">
            <span>
              Payday <strong>{scenario.paydayPercent}%</strong>
            </span>
            <span>
              Sales <strong>{scenario.salePercent}%</strong>
            </span>
            <span>
              Round-up <strong>{scenario.roundTo ? money(scenario.roundTo) : 'Off'}</strong>
            </span>
          </div>
          <Button onClick={() => open('rules')}>Edit saving rules</Button>
        </section>
      </div>
      <section className="panel spaced">
        <Header title="Goal pockets">
          <Button onClick={() => open('goal_create')}>
            <Plus size={16} /> New goal
          </Button>
        </Header>
        {scenario.goals.length ? (
          <div className="future-goals">
            {scenario.goals.map((goal) => (
              <Goal
                key={goal.id}
                goal={goal}
                action={<Button onClick={() => open('goal_transfer', { goal })}>Move money</Button>}
              />
            ))}
          </div>
        ) : (
          <p className="future-empty">Create a goal to track how much you’ve set aside.</p>
        )}
      </section>
      <section className="panel spaced">
        <Header
          title="Fixed-term deposits"
          description="Choose 30, 90 or 180 days at a simulated 4.50% annual rate."
        >
          <Button onClick={() => open('term_open')}>
            <Plus size={16} /> Open a term
          </Button>
        </Header>
        {scenario.terms.length ? (
          scenario.terms.map((term) => (
            <div className="future-row" key={term.id}>
              <div>
                <strong>{term.title}</strong>
                <small>
                  {futureDate(term.date)} · {termStatus[term.status]}
                </small>
              </div>
              <div>
                <strong>{money(term.principal)}</strong>
                <small>Interest at maturity {money(term.interest)}</small>
              </div>
              {term.status === 'active' && (
                <Button onClick={() => open('term_release', { term })}>Release early</Button>
              )}
            </div>
          ))
        ) : (
          <p className="future-empty">Open a term deposit to get a maturity date and payout.</p>
        )}
      </section>
    </>
  );
}

function Loans({ scenario, open, act, pending }) {
  return (
    <section className="panel">
      <Header
        title="Installment loans"
        description="Compare a quote, then try the repayment schedule in your scenario."
      >
        <Button onClick={() => open('loan_open')} primary>
          <Plus size={16} /> Quote a loan
        </Button>
      </Header>
      {!scenario.loans.length && (
        <p className="future-empty">
          Your first quote shows each monthly payment and the total cost.
        </p>
      )}
      {scenario.loans.map((loan) => {
        const next = loan.installments.find((item) => !item.paid);
        const late = loan.installments.filter((item) => item.late && !item.paid).length;
        return (
          <article className="future-loan" key={loan.id}>
            <Header
              title={loan.title}
              description={`${money(loan.principal)} borrowed · ${loan.months} months`}
            >
              <div className="future-loan-balance">
                <small>Remaining</small>
                <strong>{money(loan.remaining)}</strong>
              </div>
            </Header>
            {next ? (
              <div className="future-loan-actions">
                <Button onClick={() => open('loan_pay', { loan, next })} disabled={pending}>
                  Pay next installment
                </Button>
                <Button
                  onClick={() =>
                    act(
                      'loan_autopay',
                      { id: loan.id, enabled: !loan.autopay },
                      `Autopay turned ${loan.autopay ? 'off' : 'on'}.`,
                      false,
                    )
                  }
                  disabled={pending}
                >
                  Autopay {loan.autopay ? 'on' : 'off'}
                </Button>
                {late > 0 && <span className="future-pill late">{late} due</span>}
              </div>
            ) : (
              <span className="future-pill">Repaid</span>
            )}
            <details>
              <summary>Repayment schedule</summary>
              {loan.installments.map((item) => (
                <div className="future-row" key={item.number}>
                  <div>
                    <strong>Installment {item.number}</strong>
                    <small>{futureDate(item.date)}</small>
                  </div>
                  <strong>{money(item.amount)}</strong>
                  <span className={`future-pill${item.late && !item.paid ? ' late' : ''}`}>
                    {item.paid ? 'Paid' : item.late ? 'Due' : 'Scheduled'}
                  </span>
                </div>
              ))}
            </details>
          </article>
        );
      })}
    </section>
  );
}

function ScheduledRows({ items, stop }) {
  const kinds = { income: 'Income', sale: 'Sale', bill: 'Bill' };
  const frequencies = { once: 'Once', weekly: 'Weekly', monthly: 'Monthly' };
  return items.map((item) => (
    <div className="future-row" key={item.id}>
      <div>
        <strong>{item.title}</strong>
        <small>
          {futureDate(item.date)} · {kinds[item.kind]} · {frequencies[item.cadence]}
        </small>
      </div>
      <strong>{money(item.amount)}</strong>
      {stop && (
        <button
          className="text-button"
          onClick={() => stop(item)}
          aria-label={`Stop ${item.title}`}
        >
          Stop
        </button>
      )}
    </div>
  ));
}

function Calendar({ scenario, open }) {
  return (
    <section className="panel">
      <Header
        title="Cash-flow calendar"
        description="Income, merchant sales and bills run when you advance past their date."
      >
        <Button onClick={() => open('schedule_add')} primary>
          <Plus size={16} /> Add calendar item
        </Button>
      </Header>
      {scenario.schedule.length ? (
        <ScheduledRows items={scenario.schedule} stop={(item) => open('schedule_stop', { item })} />
      ) : (
        <p className="future-empty">Add a one-time or recurring calendar item.</p>
      )}
    </section>
  );
}

function Timeline({ events }) {
  return (
    <section className="panel">
      <Header
        title="Scenario timeline"
        description="The last 24 events and the wallet balance after each one."
      />
      {events.map((event) => (
        <div className="future-row" key={event.id}>
          <div>
            <strong>{event.label}</strong>
            <small>
              {futureDate(event.date)} · {movements[event.kind] ?? event.kind}
            </small>
          </div>
          <div>
            <strong>{money(event.amount)}</strong>
            <small>Wallet {money(event.wallet)}</small>
          </div>
        </div>
      ))}
    </section>
  );
}

const dialogs = {
  create: 'New scenario',
  savings: 'Transfer savings',
  rules: 'Saving rules',
  goal_create: 'New goal pocket',
  goal_transfer: 'Move goal money',
  term_open: 'Open a term deposit',
  term_release: 'Release term deposit early',
  purchase: 'Record a simulated purchase',
  schedule_add: 'Add calendar item',
  schedule_stop: 'Stop calendar item',
  loan_open: 'Quote a simulated loan',
  loan_pay: 'Pay next installment',
};
const messages = {
  create: 'Scenario ready.',
  savings: 'Savings transfer recorded.',
  rules: 'Saving rules updated.',
  goal_create: 'Goal pocket opened.',
  goal_transfer: 'Goal transfer recorded.',
  term_open: 'Term deposit opened.',
  term_release: 'Term principal returned to your wallet.',
  purchase: 'Purchase recorded.',
  schedule_add: 'Calendar item scheduled.',
  schedule_stop: 'Calendar item stopped.',
  loan_open: 'Loan funded in your simulated wallet.',
  loan_pay: 'Installment paid.',
};

function FutureDialog({ dialog, scenario, persona, notice, pending, act, close }) {
  const { kind, term, goal, loan, next, item } = dialog;
  const [preset, setPreset] = useState(dialog.preset ?? 'blank');
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const defaultDate = scenario?.date ?? startToday();
  const effectiveBusy = quoting || pending;
  async function submit(event) {
    event.preventDefault();
    const input = fields(event);
    if (kind === 'create') input.preset = preset;
    if (kind === 'goal_transfer') input.id = goal.id;
    if (kind === 'term_release') input.id = term.id;
    if (kind === 'schedule_stop') input.id = item.id;
    if (kind === 'loan_pay') input.id = loan.id;
    if (kind === 'loan_open' && !quote) {
      setQuoting(true);
      setQuoteError('');
      try {
        setQuote(
          await bank(persona, 'future_quote', { amount: input.amount, months: input.months }),
        );
      } catch (error) {
        setQuoteError(error.message);
      } finally {
        setQuoting(false);
      }
      return;
    }
    if (kind === 'loan_open') input.autopay = input.autopay === 'on';
    await act(kind, input, messages[kind]);
  }
  return (
    <Dialog title={dialogs[kind]} close={close}>
      <form
        className="form-stack future-form"
        onSubmit={submit}
        onChange={(event) => {
          if (kind === 'loan_open' && ['amount', 'months'].includes(event.target.name)) {
            setQuote(null);
            setQuoteError('');
          }
        }}
      >
        {kind === 'create' && (
          <>
            <label>
              Template
              <select value={preset} onChange={(event) => setPreset(event.target.value)}>
                {Object.entries(templates).map(([key, template]) => (
                  <option value={key} key={key}>
                    {template.title}
                  </option>
                ))}
              </select>
            </label>
            <NameInput
              key={`name-${preset}`}
              label="Scenario name"
              value={templates[preset].title}
            />
            <MoneyInput
              key={`amount-${preset}`}
              label="Starting wallet (VND)"
              value={templates[preset].balance}
              zero
            />
            <label>
              Start date
              <input name="date" type="date" defaultValue={defaultDate} required />
            </label>
          </>
        )}
        {['savings', 'goal_transfer'].includes(kind) && (
          <>
            {goal && (
              <p className="muted">
                {goal.title} · {money(goal.saved)} saved
              </p>
            )}
            <label>
              Direction
              <select name="direction">
                <option value="deposit">From wallet</option>
                <option value="withdraw">Back to wallet</option>
              </select>
            </label>
            <MoneyInput />
          </>
        )}
        {kind === 'goal_create' && (
          <>
            <NameInput label="Goal name" />
            <MoneyInput label="Savings target (VND)" />
            <label>
              Target date
              <input
                name="date"
                type="date"
                min={shiftDate(defaultDate, 1)}
                defaultValue={shiftDate(defaultDate, 90)}
                required
              />
            </label>
          </>
        )}
        {kind === 'rules' && (
          <>
            <label>
              Save from each payday (%)
              <input
                name="payday_percent"
                type="number"
                inputMode="numeric"
                min="0"
                max="100"
                defaultValue={scenario.paydayPercent}
                required
              />
            </label>
            <label>
              Reserve from each sale (%)
              <input
                name="sale_percent"
                type="number"
                inputMode="numeric"
                min="0"
                max="100"
                defaultValue={scenario.salePercent}
                required
              />
            </label>
            <label>
              Round purchases to
              <select name="round_to" defaultValue={scenario.roundTo}>
                <option value="0">Off</option>
                <option value="1000">Next ₫1,000</option>
                <option value="5000">Next ₫5,000</option>
                <option value="10000">Next ₫10,000</option>
              </select>
            </label>
          </>
        )}
        {kind === 'purchase' && (
          <>
            <NameInput label="Purchase name" value={dialog.prefill?.title} />
            <MoneyInput value={dialog.prefill?.amount} />
            <p className="muted">This records a Future Lab purchase from the scenario wallet.</p>
          </>
        )}
        {kind === 'term_open' && (
          <>
            <NameInput label="Deposit name" />
            <MoneyInput />
            <label>
              Term
              <select name="days">
                <option value="30">30 days</option>
                <option value="90">90 days</option>
                <option value="180">180 days</option>
              </select>
            </label>
            <p className="muted">The 4.50% simulated annual interest is paid at maturity.</p>
          </>
        )}
        {kind === 'term_release' && (
          <p className="muted">
            {money(term.principal)} goes to your wallet. Releasing early forfeits the{' '}
            {money(term.interest)} maturity interest.
          </p>
        )}
        {kind === 'schedule_add' && (
          <>
            <NameInput label="Calendar item" />
            <MoneyInput />
            <label>
              Type
              <select name="kind">
                <option value="income">Payday or other income</option>
                <option value="sale">Merchant sale</option>
                <option value="bill">Bill or expense</option>
              </select>
            </label>
            <label>
              Frequency
              <select name="cadence">
                <option value="once">Once</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </label>
            <label>
              First date
              <input
                name="date"
                type="date"
                min={shiftDate(defaultDate, 1)}
                defaultValue={shiftDate(defaultDate, 7)}
                required
              />
            </label>
          </>
        )}
        {kind === 'schedule_stop' && (
          <p className="muted">Stop future occurrences of {item.title}?</p>
        )}
        {kind === 'loan_open' && (
          <>
            <NameInput label="Loan name" />
            <MoneyInput label="Amount to borrow (VND)" />
            <label>
              Term
              <select name="months" defaultValue="6">
                <option value="3">3 months</option>
                <option value="6">6 months</option>
                <option value="12">12 months</option>
                <option value="24">24 months</option>
              </select>
            </label>
            <label className="check-label">
              <input type="checkbox" name="autopay" /> Pay installments automatically
            </label>
            {quote && (
              <dl className="future-quote">
                <div>
                  <dt>Typical monthly payment</dt>
                  <dd>{money(quote.installment)}</dd>
                </div>
                <div>
                  <dt>Final monthly payment</dt>
                  <dd>{money(quote.lastInstallment)}</dd>
                </div>
                <div>
                  <dt>Interest at {quote.rate}% yearly on the original amount</dt>
                  <dd>{money(quote.interest)}</dd>
                </div>
                <div>
                  <dt>Total repayments</dt>
                  <dd>{money(quote.total)}</dd>
                </div>
              </dl>
            )}
          </>
        )}
        {kind === 'loan_pay' && (
          <p className="muted">
            Pay {money(next.amount)} toward {loan.title}. The installment was scheduled for{' '}
            {futureDate(next.date)}.
          </p>
        )}
        {quoteError && <Notice danger>{quoteError}</Notice>}
        {notice && <Notice danger={notice.error}>{notice.message}</Notice>}
        <button className="button primary" disabled={effectiveBusy}>
          {effectiveBusy
            ? 'Working…'
            : kind === 'loan_open'
              ? quote
                ? 'Open simulated loan'
                : 'Calculate quote'
              : kind === 'create'
                ? 'Start scenario'
                : 'Confirm'}{' '}
          <ArrowRight size={17} />
        </button>
      </form>
    </Dialog>
  );
}
