export function percentToNumber(
  value: string | number | null | undefined,
): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const cleaned = value.replace('%', '').trim();
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseNumberValue(
  value: string | number | null | undefined,
): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (value === null || value === undefined) return 0;
  const parsed = Number.parseFloat(String(value).replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseDurationSeconds(
  value: string | number | null | undefined,
): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const trimmed = String(value).trim();
  const match = /^(\d+):(\d{2})$/.exec(trimmed);
  if (match) {
    const minutes = Number.parseInt(match[1], 10);
    const seconds = Number.parseInt(match[2], 10);
    return Number.isFinite(minutes) && Number.isFinite(seconds)
      ? minutes * 60 + seconds
      : 0;
  }
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatDurationDisplay(
  value: string | number | null | undefined,
): string {
  if (typeof value === 'string' && value.includes(':')) return value;
  const seconds = parseDurationSeconds(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return '--';
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  return `${minutes}:${remainder.toString().padStart(2, '0')}`;
}

export function formatPercentDisplay(
  value: string | number | null | undefined,
  decimals = 1,
): string {
  let num = percentToNumber(value);
  // treat fractional inputs (0-1) as ratios, convert to percentage
  if (num <= 1 && num >= 0) num = num * 100;
  if (!Number.isFinite(num)) return '--';
  return `${num.toFixed(decimals)}%`;
}

export function formatNumberDisplay(
  value: string | number | null | undefined,
  decimals = 0,
): string {
  const num = parseNumberValue(value);
  return Number.isFinite(num) ? num.toFixed(decimals) : '--';
}

export function parseKdaValue(
  value: string | number | null | undefined,
): number {
  if (value === null || value === undefined) return 0;
  const raw =
    typeof value === 'number' ? value : value.toString().toLowerCase();
  if (raw === 'perfect') return Number.POSITIVE_INFINITY;
  const parsed = parseNumberValue(raw as any);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatKdaDisplay(
  value: string | number | null | undefined,
): string {
  const kda = parseKdaValue(value);
  if (!Number.isFinite(kda) || kda === Number.POSITIVE_INFINITY)
    return 'Perfect';
  return kda.toFixed(1);
}
