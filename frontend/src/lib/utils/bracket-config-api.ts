import type { SeriesId } from '$lib/types/bracket';

type Fetcher = typeof fetch;

export interface BracketConfigMatchupDTO {
  matchId: string;
  teamAId: string | null;
  teamBId: string | null;
}

export interface BracketConfigDTO {
  collectionId: string;
  tournamentId: string;
  stageId: string | null;
  source: 'auto' | 'manual';
  createdAt: string | null;
  updatedAt: string | null;
  matchups: BracketConfigMatchupDTO[];
  bestOfByRound?: Record<string, SeriesId>;
}

export interface BracketConfigParams {
  collectionId: string;
  tournamentId: string;
  stageId?: string | null;
}

export interface SaveBracketConfigParams extends BracketConfigParams {
  matchups: BracketConfigMatchupDTO[];
  bestOfByRound?: Record<number, SeriesId>;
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
}: BracketConfigParams): string =>
  `/api/collections/${encodeURIComponent(collectionId)}/tournaments/${encodeURIComponent(tournamentId)}/bracket-config${toQuery(stageId)}`;

export async function fetchBracketConfig(
  fetcher: Fetcher,
  params: BracketConfigParams,
): Promise<BracketConfigDTO | null> {
  const response = await fetcher(buildUrl(params));
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error('Failed to load bracket configuration.');
  }
  const payload = (await response.json()) as { data?: BracketConfigDTO | null };
  return payload?.data ?? null;
}

export async function saveBracketConfig(
  fetcher: Fetcher,
  params: SaveBracketConfigParams,
): Promise<BracketConfigDTO | null> {
  const response = await fetcher(buildUrl(params), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      stageId: params.stageId,
      matchups: params.matchups,
      bestOfByRound: params.bestOfByRound,
    }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => null);
    throw new Error(text || 'Failed to save bracket configuration.');
  }
  const payload = (await response.json()) as { data?: BracketConfigDTO | null };
  return payload?.data ?? null;
}
