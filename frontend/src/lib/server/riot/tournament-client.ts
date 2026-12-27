export class RiotApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly retryAfterMs = 60_000,
  ) {
    super(
      status === 403
        ? 'Riot denied access. Live lobby codes require tournament-v5 approval for this API key.'
        : status === 401
          ? 'Riot rejected the API key. Update the server configuration.'
          : status === 429
            ? 'Riot is rate limiting requests. PickL will retry later.'
            : status === 404
              ? 'Riot has not made this result available yet.'
              : 'Riot is temporarily unavailable. PickL will retry later.',
    );
  }
}

export type RiotTournamentGame = {
  gameId: number;
  shortCode: string;
  region: string;
  metaData: string;
  startTime: number;
  winningTeam: Array<{ puuid: string }>;
  losingTeam: Array<{ puuid: string }>;
};

export class RiotTournamentClient {
  constructor(
    private readonly key: string,
    private readonly mode: 'stub' | 'live',
    private readonly request: typeof fetch = fetch,
  ) {}

  private get base() {
    return `/lol/tournament${this.mode === 'stub' ? '-stub' : ''}/v5`;
  }

  private async call<T>(path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await this.request(
        `https://americas.api.riotgames.com${path}`,
        {
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            'X-Riot-Token': this.key,
            ...(body === undefined
              ? {}
              : { 'Content-Type': 'application/json' }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(12_000),
          redirect: 'error',
        },
      );
    } catch {
      throw new RiotApiError(503);
    }
    if (!response.ok) {
      const delay = Number(response.headers.get('Retry-After'));
      throw new RiotApiError(
        response.status,
        Number.isFinite(delay) && delay > 0 ? delay * 1000 : 60_000,
      );
    }
    try {
      return (await response.json()) as T;
    } catch {
      throw new RiotApiError(502);
    }
  }

  async account(riotId: string) {
    const [name, tag] = riotId.split('#');
    const account = await this.call<{
      puuid: string;
      gameName: string;
      tagLine: string;
    }>(
      `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`,
    );
    if (!account.puuid || !account.gameName || !account.tagLine)
      throw new RiotApiError(502);
    return account;
  }

  async provider(url: string): Promise<number> {
    const id = await this.call<number>(`${this.base}/providers`, {
      region: 'NA',
      url,
    });
    if (!Number.isSafeInteger(id) || id <= 0) throw new RiotApiError(502);
    return id;
  }

  async tournament(providerId: number, name: string): Promise<number> {
    const id = await this.call<number>(`${this.base}/tournaments`, {
      providerId,
      name,
    });
    if (!Number.isSafeInteger(id) || id <= 0) throw new RiotApiError(502);
    return id;
  }

  async code(
    tournamentId: number,
    puuids: string[],
    metadata: string,
  ): Promise<string> {
    const codes = await this.call<string[]>(
      `${this.base}/codes?count=1&tournamentId=${tournamentId}`,
      {
        allowedParticipants: puuids,
        enoughPlayers: true,
        metadata,
        mapType: 'SUMMONERS_RIFT',
        pickType: 'TOURNAMENT_DRAFT',
        spectatorType: 'LOBBYONLY',
        teamSize: 5,
      },
    );
    if (
      !Array.isArray(codes) ||
      codes.length !== 1 ||
      typeof codes[0] !== 'string' ||
      !codes[0] ||
      codes[0].length > 256
    ) {
      throw new RiotApiError(502);
    }
    return codes[0];
  }

  games(code: string): Promise<RiotTournamentGame[]> {
    if (this.mode === 'stub')
      throw new Error('Stub codes cannot import real games.');
    return this.call(`${this.base}/games/by-code/${encodeURIComponent(code)}`);
  }

  match(matchId: string): Promise<unknown> {
    if (!/^NA1_\d+$/.test(matchId)) throw new Error('Invalid NA match ID.');
    return this.call(`/lol/match/v5/matches/${matchId}`);
  }
}
