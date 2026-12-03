import { cn } from '@/admin/lib/utils';

const TONES = {
  primary: 'bg-primary-50 text-primary-700',
  success: 'bg-success-bg text-success',
  warning: 'bg-warning-bg text-warning',
  error: 'bg-error-bg text-error',
  neutral: 'bg-neutral-100 text-neutral-600',
};

export function StatCard({ label, value, change, hint, icon: Icon, tone = 'primary' }) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm md:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-neutral-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-[-0.025em] text-neutral-900">{value}</p>
          {change ? (
            <p
              className={cn(
                'mt-1 text-xs font-medium',
                change.startsWith('-') ? 'text-error' : 'text-success',
              )}
            >
              {change}
            </p>
          ) : hint ? (
            <p className="mt-1 text-xs text-neutral-400">{hint}</p>
          ) : null}
        </div>
        {Icon ? (
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-lg',
              TONES[tone] ?? TONES.primary,
            )}
          >
            <Icon size={20} strokeWidth={2} aria-hidden="true" />
          </span>
        ) : null}
      </div>
    </div>
  );
}
