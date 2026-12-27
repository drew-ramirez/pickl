// Run alongside the web server. The database owns job state and leases; this process is just a clock.
import { setTimeout as sleep } from 'node:timers/promises';

const origin =
  process.env.RIOT_TOURNAMENT_WORKER_ORIGIN || 'http://127.0.0.1:3000';
const secret = process.env.RIOT_TOURNAMENT_JOB_SECRET;
if (!secret || secret.length < 32)
  throw new Error(
    'RIOT_TOURNAMENT_JOB_SECRET must contain at least 32 characters.',
  );
const endpoint = new URL('/api/internal/riot/process', origin);
if (
  endpoint.protocol !== 'https:' &&
  !(
    endpoint.protocol === 'http:' &&
    ['localhost', '127.0.0.1', 'pickl-web'].includes(endpoint.hostname)
  )
) {
  throw new Error('Use HTTPS or a local web service for the Riot worker.');
}
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    stopping = true;
  });
do {
  let delay = 15_000;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(120_000),
      redirect: 'error',
    });
    if (!response.ok)
      console.warn(`[riot-worker] Processor returned HTTP ${response.status}.`);
    else if ((await response.json()).processed) delay = 1_000;
  } catch {
    console.warn('[riot-worker] Processor unavailable; retrying.');
  }
  if (process.argv.includes('--once') || stopping) break;
  await sleep(delay);
} while (!stopping);
