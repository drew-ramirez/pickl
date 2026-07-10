// tiny formatting and diff helpers for chips
export const fmt = (n: number) =>
  Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${Math.round(n)}`;

export function arrowDiff(n: number, unit = '', asInt = false) {
  const v = asInt ? Math.round(n) : n;
  if (n > 0) return { text: `→ +${fmt(v)}${unit}`, tilt: 'Red Side' as const };
  if (n < 0)
    return {
      text: `← +${fmt(Math.abs(v))}${unit}`,
      tilt: 'Blue Side' as const,
    };
  return { text: '· even', tilt: 'even' as const };
}

export const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
export const pp = (x: number) => `${(x * 100).toFixed(1)} pp`;
