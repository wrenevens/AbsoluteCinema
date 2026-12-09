import { createClient } from '@supabase/supabase-js';

const endpoint = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const auth =
  endpoint && publishableKey
    ? createClient(endpoint, publishableKey, {
        auth: { storageKey: 'ap-bank-user-session', persistSession: true, flowType: 'pkce' },
      })
    : null;
export const demoAvailable = import.meta.env.DEV;

export async function bank(persona, command, input = {}) {
  if (persona) {
    const response = await fetch('/__ap_demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ persona, command, input }),
    });
    const payload = await response.json();
    if (!response.ok)
      throw new Error(payload.error || 'The local simulation could not finish the request');
    return payload.data;
  }
  if (!auth) throw new Error('Connect the app to your Supabase project first.');
  let response;
  if (command.startsWith('future_'))
    response = await auth.rpc('ap_bank_future', { command: command.slice(7), input });
  else if (command === 'receipt_details') response = await auth.rpc('ap_bank_receipt', input);
  else response = await auth.rpc('ap_bank', { command, input });
  const { data, error } = response;
  if (error) throw new Error(error.message);
  return data;
}

const moneyNumber = new Intl.NumberFormat('en-US');
export const money = (value) => `₫${moneyNumber.format(BigInt(value ?? 0))}`;
export const date = (value, options) =>
  new Intl.DateTimeFormat(
    'en-GB',
    options ?? { day: 'numeric', month: 'short', year: 'numeric' },
  ).format(new Date(value));
export const shortRef = (value) => (value ? value.slice(0, 8).toUpperCase() : '—');

export function paymentReference(value) {
  let candidate = String(value ?? '').trim();
  if (/^https?:\/\//i.test(candidate)) {
    try {
      candidate = new URL(candidate).searchParams.get('pay') ?? '';
    } catch {
      return '';
    }
  }
  const match = candidate.match(/^(?:apbank:pay:)?([a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/i);
  return match?.[1] ?? '';
}

export function rememberId(scope) {
  const key = `ap-bank-request:${scope}`;
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

export function forgetId(scope) {
  localStorage.removeItem(`ap-bank-request:${scope}`);
}

export function exportCsv(name, rows) {
  const escape = (value) => {
    const text = String(value ?? '');
    return `"${(/^[=+\-@\r\n\t]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
  };
  const url = URL.createObjectURL(
    new Blob([rows.map((row) => row.map(escape).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
