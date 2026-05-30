/** Utilities for formatting dates, durations, etc. consistently across the UI. */

export function fmtLocal(iso: string, opts?: Intl.DateTimeFormatOptions): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...opts,
  });
}

export function fmtTimeOnly(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function fmtDayHeader(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const ds = new Date(d);
  ds.setHours(0, 0, 0, 0);

  if (ds.getTime() === today.getTime()) return "Today";
  if (ds.getTime() === tomorrow.getTime()) return "Tomorrow";
  return d.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export function fmtCountdown(iso: string): {
  text: string;
  isLive: boolean;
  isPast: boolean;
} {
  const target = new Date(iso).getTime();
  const diff = target - Date.now();
  if (diff <= 0 && diff > -2 * 60 * 60 * 1000) {
    return { text: "LIVE", isLive: true, isPast: false };
  }
  if (diff <= 0) return { text: "FINAL", isLive: false, isPast: true };
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  if (h >= 24) return { text: `in ${Math.floor(h / 24)}d`, isLive: false, isPast: false };
  if (h > 0) return { text: `in ${h}h ${m}m`, isLive: false, isPast: false };
  return { text: `in ${m}m`, isLive: false, isPast: false };
}

export function getClientTzOffsetMinutes(): number {
  // JS getTimezoneOffset returns minutes WEST of UTC; we want minutes EAST of UTC.
  return -new Date().getTimezoneOffset();
}
