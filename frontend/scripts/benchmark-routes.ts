type BenchCase = {
  name: string;
  path: string;
  repeats?: number;
};

type BenchResult = {
  name: string;
  path: string;
  status: number;
  runs: number[];
  averageMs: number;
  warmAverageMs: number;
  minMs: number;
  maxMs: number;
};

const baseUrl = process.env.BENCH_BASE_URL ?? 'http://127.0.0.1:5173';
const collectionId = process.env.BENCH_COLLECTION_ID ?? 'default';
const tournamentId = process.env.BENCH_TOURNAMENT_ID ?? '';
const deepPage = process.env.BENCH_MATCHES_DEEP_PAGE ?? '25';
const repeats = Math.max(1, Number(process.env.BENCH_REPEATS ?? '2'));

function dashboardPath(path: string, query = ''): string {
  const suffix = query ? `?${query}` : '';
  return `/${collectionId}/dashboard${path}${suffix}`;
}

const tournamentQuery = tournamentId
  ? `scope=tournament:${encodeURIComponent(tournamentId)}&tournamentId=${encodeURIComponent(tournamentId)}`
  : '';

const cases: BenchCase[] = [
  {
    name: 'games search',
    path: `/api/games/search?collectionId=${encodeURIComponent(collectionId)}&limit=10&q=final`,
  },
  { name: 'dashboard stats cold/warm', path: dashboardPath('', 'scope=all') },
  {
    name: 'players partial stats cold/warm',
    path: dashboardPath('/players', 'scope=all'),
  },
  {
    name: 'champions partial stats cold/warm',
    path: dashboardPath('/champions', 'scope=all'),
  },
  {
    name: 'matches page 1',
    path: dashboardPath('/matches', 'page=1&limit=10'),
  },
  {
    name: 'matches deep page',
    path: dashboardPath('/matches', `page=${deepPage}&limit=10`),
  },
  { name: 'pickup seasons', path: dashboardPath('/pickems') },
  {
    name: 'pickems leaderboard',
    path: dashboardPath('/pickems/leaderboard', tournamentQuery),
  },
  {
    name: 'pickems status',
    path: `/api/collections/${encodeURIComponent(collectionId)}/pickems/status${
      tournamentQuery ? `?${tournamentQuery}` : ''
    }`,
  },
];

async function timeFetch(
  path: string,
): Promise<{ status: number; durationMs: number }> {
  const url = new URL(path, baseUrl);
  const start = performance.now();
  const response = await fetch(url, {
    headers: {
      accept: 'application/json,text/html',
    },
  });
  await response.arrayBuffer();
  return {
    status: response.status,
    durationMs: performance.now() - start,
  };
}

function summarize(
  result: Omit<BenchResult, 'averageMs' | 'warmAverageMs' | 'minMs' | 'maxMs'>,
): BenchResult {
  const sum = result.runs.reduce((total, run) => total + run, 0);
  const warmRuns = result.runs.length > 1 ? result.runs.slice(1) : result.runs;
  const warmSum = warmRuns.reduce((total, run) => total + run, 0);
  return {
    ...result,
    averageMs: sum / result.runs.length,
    warmAverageMs: warmSum / warmRuns.length,
    minMs: Math.min(...result.runs),
    maxMs: Math.max(...result.runs),
  };
}

function formatMs(value: number): string {
  return `${value.toFixed(1)}ms`;
}

async function runCase(testCase: BenchCase): Promise<BenchResult> {
  const runs: number[] = [];
  let status = 0;
  const runCount = testCase.repeats ?? repeats;

  for (let index = 0; index < runCount; index += 1) {
    const result = await timeFetch(testCase.path);
    status = result.status;
    runs.push(result.durationMs);
  }

  return summarize({
    name: testCase.name,
    path: testCase.path,
    status,
    runs,
  });
}

const results: BenchResult[] = [];
for (const testCase of cases) {
  results.push(await runCase(testCase));
}

console.table(
  results.map((result) => ({
    name: result.name,
    status: result.status,
    runs: result.runs.map(formatMs).join(', '),
    average: formatMs(result.averageMs),
    warmAverage: formatMs(result.warmAverageMs),
    min: formatMs(result.minMs),
    max: formatMs(result.maxMs),
    path: result.path,
  })),
);

if (process.env.BENCH_OUTPUT_JSON === '1') {
  console.log(JSON.stringify(results, null, 2));
}

export {};
