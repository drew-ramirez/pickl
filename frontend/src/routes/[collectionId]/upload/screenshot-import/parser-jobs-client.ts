import {
  isJsonObject,
  normalizeDraftIdentityEnrichment,
  normalizeParserResult,
} from './types';
import type {
  DraftIdentityEnrichment,
  JsonObject,
  ScreenshotParserResult,
} from './types';

export type ParserJobStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'canceled';

export type ParserJobState = {
  jobId: string;
  status: ParserJobStatus;
  queuePosition: number | null;
  error?: string | null;
  result?: ScreenshotParserResult | null;
  diagnostics?: JsonObject | null;
  identityEnrichment?: DraftIdentityEnrichment;
  createdAt?: string;
};

export type ParserJobResponse =
  | { ok: true; data: ParserJobState }
  | { ok: false; error: string };

type ParserJobClientOptions = {
  fetcher?: typeof fetch;
};

const STATUSES = new Set<ParserJobStatus>([
  'queued',
  'running',
  'succeeded',
  'failed',
  'canceled',
]);

const errorMessage = (value: unknown, fallback: string) => {
  if (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof value.error === 'string'
  ) {
    return value.error;
  }
  return fallback;
};

export function normalizeParserJob(value: unknown): ParserJobState | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.jobId !== 'string' || !record.jobId.length) return null;
  if (
    typeof record.status !== 'string' ||
    !STATUSES.has(record.status as ParserJobStatus)
  ) {
    return null;
  }
  if (
    record.queuePosition !== undefined &&
    record.queuePosition !== null &&
    (typeof record.queuePosition !== 'number' ||
      !Number.isFinite(record.queuePosition))
  ) {
    return null;
  }

  let result: ScreenshotParserResult | null | undefined;
  if (record.result === null) result = null;
  else if (record.result !== undefined) {
    result = normalizeParserResult(record.result);
    if (!result) return null;
  }

  let diagnostics: JsonObject | null | undefined;
  if (record.diagnostics === null) diagnostics = null;
  else if (record.diagnostics !== undefined) {
    if (!isJsonObject(record.diagnostics)) return null;
    diagnostics = record.diagnostics;
  }

  let identityEnrichment: DraftIdentityEnrichment | undefined;
  if (record.identityEnrichment !== undefined) {
    const normalized = normalizeDraftIdentityEnrichment(
      record.identityEnrichment,
    );
    if (!normalized) return null;
    identityEnrichment = normalized;
  }

  return {
    jobId: record.jobId,
    status: record.status as ParserJobStatus,
    queuePosition:
      typeof record.queuePosition === 'number' ? record.queuePosition : null,
    ...(record.error === null || typeof record.error === 'string'
      ? { error: record.error }
      : {}),
    ...(result !== undefined ? { result } : {}),
    ...(diagnostics !== undefined ? { diagnostics } : {}),
    ...(identityEnrichment ? { identityEnrichment } : {}),
    ...(typeof record.createdAt === 'string'
      ? { createdAt: record.createdAt }
      : {}),
  };
}

async function parseJobResponse(
  response: Response,
  fallback: string,
): Promise<ParserJobResponse> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    return { ok: false, error: fallback };
  }
  if (!response.ok) return { ok: false, error: errorMessage(body, fallback) };
  if (typeof body !== 'object' || body === null || !('data' in body)) {
    return { ok: false, error: 'Parser job response was invalid.' };
  }
  const job = normalizeParserJob(body.data);
  return job
    ? { ok: true, data: job }
    : { ok: false, error: 'Parser job response was invalid.' };
}

export async function getParserJob(
  collectionId: string,
  jobId: string,
  options: ParserJobClientOptions = {},
): Promise<ParserJobResponse> {
  const fetcher = options.fetcher ?? fetch;
  try {
    const response = await fetcher(
      `/api/collections/${encodeURIComponent(collectionId)}/parse-jobs/${encodeURIComponent(jobId)}`,
    );
    return parseJobResponse(response, 'Failed to load parser job.');
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : 'Failed to load parser job.',
    };
  }
}

export async function submitParserJob(
  collectionId: string,
  formData: FormData,
  options: ParserJobClientOptions = {},
): Promise<ParserJobResponse> {
  const fetcher = options.fetcher ?? fetch;
  try {
    const response = await fetcher(
      `/api/collections/${encodeURIComponent(collectionId)}/parse-jobs`,
      { method: 'POST', body: formData },
    );
    return parseJobResponse(response, 'Parser queue failed');
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

type PollTimer = unknown;

export function createParserJobPoller(options: {
  poll: (jobId: string) => void | Promise<void>;
  intervalMs?: number;
  schedule?: (callback: () => void, intervalMs: number) => PollTimer;
  cancel?: (timer: PollTimer) => void;
}) {
  const schedule =
    options.schedule ??
    ((callback: () => void, intervalMs: number) =>
      globalThis.setInterval(callback, intervalMs));
  const cancel =
    options.cancel ??
    ((timer: PollTimer) =>
      globalThis.clearInterval(timer as ReturnType<typeof setInterval>));
  let timer: PollTimer | null = null;

  const stop = () => {
    if (timer === null) return;
    cancel(timer);
    timer = null;
  };

  return {
    start(jobId: string) {
      stop();
      timer = schedule(
        () => void options.poll(jobId),
        options.intervalMs ?? 5000,
      );
    },
    stop,
  };
}
