import { format, isValid } from 'date-fns';

export function formatDate(input?: string | Date | null, pattern = 'dd MMM yyyy'): string {
  if (!input) return '—';
  const d = typeof input === 'string' ? new Date(input) : input;
  return isValid(d) ? format(d, pattern) : '—';
}

export function formatDateTime(input?: string | Date | null): string {
  return formatDate(input, 'dd MMM yyyy, hh:mm a');
}

export function humanizeEnum(value?: string | null): string {
  if (!value) return '—';
  return value
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function getInitials(name?: string | null): string {
  if (!name) return 'C3';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
