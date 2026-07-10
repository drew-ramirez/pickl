type Fetcher = typeof fetch;

export interface BracketResultDTO {
  matchId: string;
  a: number;
  b: number;
}

export interface BracketResultsResponse {
  collectionId?: string;
  tournamentId?: string;
  stageId?: string | null;
  updatedAt?: string | null;
  matches: BracketResultDTO[];
}

export interface BracketResultsParams {
  collectionId: string;
  tournamentId: string;
  stageId?: string | null;
}

const toQuery = (stageId?: string | null): string => {
  if (!stageId) return '';
  const params = new URLSearchParams();
  params.set('stageId', stageId);
  const query = params.toString();
  return query.length ? `?${query}` : '';
};

const buildUrl = ({
  collectionId,
  tournamentId,
  stageId,
}: BracketResultsParams) =>
  `/api/collections/${encodeURIComponent(collectionId)}/tournaments/${encodeURIComponent(tournamentId)}/bracket-results${toQuery(stageId)}`;

export async function fetchBracketResults(
  fetcher: Fetcher,
  params: BracketResultsParams,
): Promise<BracketResultsResponse | null> {
  const response = await fetcher(buildUrl(params));
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error('Failed to load bracket results.');
  }
  const payload = (await response.json()) as {
    data?: BracketResultsResponse | null;
  };
  return payload?.data ?? { matches: [] };
}

export async function saveBracketResults(
  fetcher: Fetcher,
  params: BracketResultsParams & { matches: BracketResultDTO[] },
): Promise<BracketResultsResponse | null> {
  const response = await fetcher(buildUrl(params), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      stageId: params.stageId,
      matches: params.matches,
    }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => null);
    throw new Error(text || 'Failed to save bracket results.');
  }
  const payload = (await response.json()) as {
    data?: BracketResultsResponse | null;
  };
  return payload?.data ?? null;
}
