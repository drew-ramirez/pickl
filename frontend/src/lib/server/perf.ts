type PerfMeta = Record<string, string | number | boolean | null | undefined>;

const DEFAULT_SLOW_MS = 100;

function parseBoolean(value: string | undefined): boolean {
  return value === '1' || value === 'true';
}

function parseNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function perfEnabled(): boolean {
  if (parseBoolean(process.env.PERF_DEBUG)) return true;

  const sampleRate = parseNumber(process.env.PERF_SAMPLE_RATE, 0);
  return sampleRate > 0 && Math.random() < Math.min(1, sampleRate);
}

function shouldLog(durationMs: number): boolean {
  if (parseBoolean(process.env.PERF_DEBUG)) return true;
  const slowMs = Math.max(
    0,
    parseNumber(process.env.PERF_SLOW_MS, DEFAULT_SLOW_MS),
  );
  return (
    durationMs >= slowMs && parseNumber(process.env.PERF_SAMPLE_RATE, 0) > 0
  );
}

function cleanMeta(meta?: PerfMeta): PerfMeta | undefined {
  if (!meta) return undefined;
  return Object.fromEntries(
    Object.entries(meta).filter(
      ([, value]) => value !== undefined && value !== null,
    ),
  ) as PerfMeta;
}

export function recordPerfSpan(
  span: string,
  durationMs: number,
  meta?: PerfMeta,
): void {
  if (!shouldLog(durationMs)) return;
  const payload = {
    span,
    durationMs: Number(durationMs.toFixed(1)),
    ...cleanMeta(meta),
  };
  console.info(`[perf] ${JSON.stringify(payload)}`);
}

export async function withPerfSpan<T>(
  span: string,
  fn: () => Promise<T>,
  meta?: PerfMeta,
): Promise<T> {
  if (!perfEnabled()) {
    return fn();
  }

  const startedAt = performance.now();
  try {
    return await fn();
  } finally {
    recordPerfSpan(span, performance.now() - startedAt, meta);
  }
}

export function withPerfSpanSync<T>(
  span: string,
  fn: () => T,
  meta?: PerfMeta,
): T {
  if (!perfEnabled()) {
    return fn();
  }

  const startedAt = performance.now();
  try {
    return fn();
  } finally {
    recordPerfSpan(span, performance.now() - startedAt, meta);
  }
}
