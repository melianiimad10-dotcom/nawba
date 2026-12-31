/** `2026-12-22 14:03:22` in the organization's time zone, in every language. */
export function stampOf(time: number, timeZone: string): string {
  return new Date(time).toLocaleString('sv-SE', { timeZone });
}

/** `14:03:22` in the organization's time zone. */
export function clockOf(time: number, timeZone: string): string {
  return new Date(time).toLocaleTimeString('sv-SE', { timeZone });
}

/** `00:04:09`, for durations. */
export function durationOf(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const parts = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60];
  return parts.map((part) => String(part).padStart(2, '0')).join(':');
}
