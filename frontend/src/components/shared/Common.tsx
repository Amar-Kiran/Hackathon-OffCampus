import React from 'react';
import { Loader2, AlertTriangle, Inbox } from 'lucide-react';
import { cn } from '@/utils/cn';
import { humanizeEnum } from '@/utils/format';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'navy',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'navy' | 'emerald' | 'amber' | 'rose' | 'sky';
}) {
  const tones = {
    navy: 'bg-navy-50 text-navy-900',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
    sky: 'bg-sky-50 text-sky-700',
  };
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card transition-shadow hover:shadow-elevated">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="min-h-[2rem] text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
        </div>
        <div className={cn('rounded-xl p-2.5', tones[tone])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const safeStatus = typeof status === 'string' ? status : status == null ? '' : String(status);
  const key = safeStatus.toUpperCase();
  let style = 'bg-slate-100 text-slate-700 border-slate-200';
  if (['APPROVED', 'PRESENT', 'RESOLVED', 'PUBLISHED', 'REGISTERED', 'REGULAR_QR', 'COMPLETED', 'RETURNED', 'NORMAL', 'FOUND', 'RETURN'].includes(key)) {
    style = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'IMPORTANT', 'INDIVIDUAL_QR', 'ACTIVE', 'EXIT', 'EXITED'].includes(key)) {
    style = 'bg-amber-50 text-amber-800 border-amber-200';
  } else if (['REJECTED', 'ABSENT', 'URGENT', 'CANCELLED', 'LOST', 'EMERGENCY'].includes(key)) {
    style = 'bg-rose-50 text-rose-700 border-rose-200';
  } else if (['FACULTY_CORRECTED', 'CLOSED', 'DRAFT'].includes(key)) {
    style = 'bg-blue-50 text-blue-700 border-blue-200';
  }

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        style,
        className
      )}
    >
      {humanizeEnum(safeStatus)}
    </span>
  );
}

export function LoadingState({ message = 'Loading campus data...' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-14 text-slate-500">
      <Loader2 className="h-7 w-7 animate-spin text-navy-700" />
      <p className="mt-3 text-sm">{message}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: unknown; onRetry?: () => void }) {
  const safeMessage =
    typeof message === 'string'
      ? message
      : message && typeof message === 'object' && 'message' in message && typeof (message as { message: unknown }).message === 'string'
      ? (message as { message: string }).message
      : message
      ? String(message)
      : 'An unexpected error occurred while loading data.';
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/60 px-6 py-10 text-center">
      <AlertTriangle className="h-7 w-7 text-rose-600" />
      <p className="mt-2 text-sm font-semibold text-rose-900">Unable to load data</p>
      <p className="mt-1 max-w-md text-xs text-rose-700">{safeMessage}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
        >
          Try Again
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <Inbox className="h-8 w-8 text-slate-400" />
      <p className="mt-3 text-sm font-semibold text-slate-800">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function CampusHeroBanner({
  imageUrl,
  title,
  subtitle,
  ticker,
  badge,
  rightSlot,
}: {
  imageUrl: string;
  title: string;
  subtitle: string;
  ticker?: string | null;
  badge?: string;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div className="relative mb-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-navy-950 shadow-elevated">
      <img
        src={imageUrl || '/images/campus-hero.jpg'}
        alt="Campus360"
        className="h-52 w-full object-cover object-center opacity-70 sm:h-60"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-navy-950/90 via-navy-950/60 to-navy-950/25" />
      <div className="absolute inset-0 flex flex-col justify-between p-6 text-white sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="max-w-2xl">
            {badge && (
              <span className="mb-2 inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
                {badge}
              </span>
            )}
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h2>
            <p className="mt-1.5 text-sm text-slate-200/95 sm:text-base">{subtitle}</p>
          </div>
          {rightSlot && <div className="hidden shrink-0 sm:block">{rightSlot}</div>}
        </div>
        {ticker && (
          <div className="mt-3 inline-flex w-fit max-w-full items-center gap-2 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
            <span className="truncate">{ticker}</span>
          </div>
        )}
      </div>
    </div>
  );
}
