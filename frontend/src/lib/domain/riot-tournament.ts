import type { Role } from '$lib/types/player';
import { coreRoles } from '$lib/utils/teams';

export type TournamentMode = 'disabled' | 'stub' | 'live';
export type TournamentStatus =
  | 'creating'
  | 'waiting'
  | 'processing'
  | 'retrying'
  | 'complete'
  | 'failed'
  | 'test';
export type TournamentPlayer = {
  role: Role;
  riotId: string;
  puuid: string;
  gameName: string;
  tagLine: string;
};
export type TournamentTeam = { name: string; players: TournamentPlayer[] };
export type TournamentMatchView = {
  id: string;
  code: string | null;
  mode: 'stub' | 'live';
  status: TournamentStatus;
  message: string | null;
  gameSlug: string | null;
  teams: string[];
  createdAt: string;
};
export type TournamentAvailability = {
  mode: TournamentMode;
  enabled: boolean;
  message: string;
};
export type TournamentDraftInput = {
  requestId: string;
  teams: Array<{
    name: string;
    players: Array<{ role: Role; riotId: string }>;
  }>;
};

export class TournamentInputError extends Error {}

export function parseTournamentDraft(value: unknown): TournamentDraftInput {
  if (!value || typeof value !== 'object')
    throw new TournamentInputError('A draft is required.');
  const input = value as Record<string, unknown>;
  if (
    typeof input.requestId !== 'string' ||
    !/^[\da-f-]{36}$/i.test(input.requestId)
  ) {
    throw new TournamentInputError('A valid request ID is required.');
  }
  if (!Array.isArray(input.teams) || input.teams.length !== 2) {
    throw new TournamentInputError(
      'Tournament games require two teams of five.',
    );
  }
  const identities = new Set<string>();
  const teams = input.teams.map((raw: unknown, index) => {
    if (!raw || typeof raw !== 'object')
      throw new TournamentInputError('Invalid team.');
    const team = raw as Record<string, unknown>;
    if (!Array.isArray(team.players) || team.players.length !== 5) {
      throw new TournamentInputError(
        'Tournament games require two teams of five.',
      );
    }
    const roles = new Set<Role>();
    const players = team.players.map((rawPlayer: unknown) => {
      if (!rawPlayer || typeof rawPlayer !== 'object')
        throw new TournamentInputError('Invalid player.');
      const player = rawPlayer as Record<string, unknown>;
      const role = player.role as Role;
      if (!coreRoles.includes(role) || roles.has(role)) {
        throw new TournamentInputError('Assign each role once per team.');
      }
      roles.add(role);
      const riotId =
        typeof player.riotId === 'string' ? player.riotId.trim() : '';
      if (!/^[^#\r\n]{1,64}#[^#\s]{1,16}$/.test(riotId)) {
        throw new TournamentInputError(
          'Every drafted player needs their full Riot ID (name#tag).',
        );
      }
      const key = riotId.toLocaleLowerCase('en-US');
      if (identities.has(key))
        throw new TournamentInputError('A player cannot appear on both teams.');
      identities.add(key);
      return { role, riotId };
    });
    return {
      name:
        typeof team.name === 'string' && team.name.trim()
          ? team.name.trim().slice(0, 80)
          : index === 0
            ? 'Blue Side'
            : 'Red Side',
      players,
    };
  });
  return { requestId: input.requestId, teams };
}

export function parseTournamentCallback(value: unknown): {
  code: string;
  metadata: string;
} {
  if (!value || typeof value !== 'object')
    throw new TournamentInputError('Invalid callback.');
  const input = value as Record<string, unknown>;
  if (
    typeof input.shortCode !== 'string' ||
    !input.shortCode ||
    input.shortCode.length > 256 ||
    typeof input.metaData !== 'string' ||
    input.metaData.length > 512
  ) {
    throw new TournamentInputError('Invalid callback.');
  }
  return { code: input.shortCode, metadata: input.metaData };
}
