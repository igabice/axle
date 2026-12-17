import type { Limits, Verdict } from './types';

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  // A session date is a calendar day, not an instant. Parsing an ISO timestamp
  // (midnight UTC) in a western timezone would print the day before.
  const calendar = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const date = calendar
    ? new Date(Number(calendar[1]), Number(calendar[2]) - 1, Number(calendar[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function verdictLabel(verdict: Verdict): string {
  if (verdict === 'acc') return 'ACC';
  if (verdict === 'rej') return 'REJ';
  return '—';
}

export function formatNumber(value: number | null | undefined, decimals = 3): string {
  if (value === null || value === undefined) return '—';
  return value.toFixed(decimals);
}

export function toleranceLabel(limits?: Limits | null): string {
  if (!limits) return '—';
  const decimals = limits.decimals ?? 3;
  const unit = limits.unit && limits.unit !== 'in' ? ` ${limits.unit}` : '';
  if (limits.lsl !== null && limits.usl !== null) {
    return `${formatNumber(limits.lsl, decimals)} – ${formatNumber(limits.usl, decimals)}${unit}`;
  }
  if (limits.usl !== null) return `max ${formatNumber(limits.usl, decimals)}${unit}`;
  if (limits.lsl !== null) return `min ${formatNumber(limits.lsl, decimals)}${unit}`;
  return '—';
}

export function humanise(value: string): string {
  return value.replace(/_/g, ' ');
}

/** An open sheet older than this is stale and needs a nudge. */
export const STALE_OPEN_HOURS = 8;

export function isStaleOpen(startedAt?: string | null): boolean {
  if (!startedAt) return false;
  const started = new Date(startedAt).getTime();
  if (Number.isNaN(started)) return false;
  return Date.now() - started > STALE_OPEN_HOURS * 3600 * 1000;
}

/** How long a sheet has been open, in short words. */
export function formatAge(startedAt?: string | null): string {
  if (!startedAt) return '—';
  const started = new Date(startedAt).getTime();
  if (Number.isNaN(started)) return '—';
  const minutes = Math.max(0, Math.round((Date.now() - started) / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h`;
  return `${Math.floor(hours / 24)} days`;
}
