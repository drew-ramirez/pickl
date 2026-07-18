import { lobbyParticipantKey } from '$lib/domain/inhouse-lobby';
import type {
  InhouseSessionParticipant,
  InhouseSessionSeed,
  VerifiedRiotIdentitySnapshot,
} from '$lib/domain/inhouse-session';
import type { Role } from '$lib/types/player';
import { coreRoles } from '$lib/utils/teams';

export type PendingMatchPlayer = {
  role: Role;
  displayName: string;
  riotId: string;
  puuid: string | null;
};

export type PendingMatchTeam = {
  side: 'blue' | 'red';
  name: string;
  players: PendingMatchPlayer[];
};

export type PendingMatchValidation =
  | { ok: true; teams: [PendingMatchTeam, PendingMatchTeam] }
  | { ok: false; error: string };

export function unlinkedPendingPlayerNames(
  teams: readonly PendingMatchTeam[],
): string[] {
  const names = new Map<string, string>();
  for (const player of teams.flatMap((team) => team.players)) {
    if (player.puuid) continue;
    const name = player.displayName.trim();
    const key = lobbyParticipantKey(name);
    if (key && !names.has(key)) names.set(key, name);
  }
  return [...names.values()];
}

export function verifiedRiotIdentitiesForTeams(
  teams: readonly PendingMatchTeam[],
  seed: InhouseSessionSeed,
): VerifiedRiotIdentitySnapshot[] {
  const draftedPuuids = new Set(
    teams.flatMap((team) =>
      team.players.flatMap((player) => (player.puuid ? [player.puuid] : [])),
    ),
  );
  const identities = new Map<string, VerifiedRiotIdentitySnapshot>();
  for (const participant of seed.participants) {
    const verified = participant.verifiedRiotIdentity;
    if (!verified || !draftedPuuids.has(verified.puuid)) continue;
    identities.set(verified.puuid, structuredClone(verified));
  }
  return [...identities.values()];
}

function findSeedParticipant(
  input: Record<string, unknown>,
  participants: InhouseSessionParticipant[],
): InhouseSessionParticipant | null {
  const puuid = typeof input.puuid === 'string' ? input.puuid.trim() : '';
  if (puuid) {
    return (
      participants.find((participant) => participant.puuid === puuid) ?? null
    );
  }
  const key = lobbyParticipantKey(input.riotId ?? input.displayName);
  return (
    participants.find(
      (participant) =>
        !participant.puuid &&
        (lobbyParticipantKey(participant.riotId) === key ||
          lobbyParticipantKey(participant.displayName) === key),
    ) ?? null
  );
}

export function validatePendingMatchTeams(
  value: unknown,
  seed: InhouseSessionSeed,
): PendingMatchValidation {
  if (seed.participantCount !== 10 || seed.participants.length !== 10) {
    return {
      ok: false,
      error: 'Saving for screenshots requires a standard ten-player draft.',
    };
  }
  if (!Array.isArray(value) || value.length !== 2) {
    return { ok: false, error: 'Exactly two teams are required.' };
  }

  const used = new Set<string>();
  const teams: PendingMatchTeam[] = [];
  for (let teamIndex = 0; teamIndex < value.length; teamIndex += 1) {
    const rawTeam = value[teamIndex];
    if (!rawTeam || typeof rawTeam !== 'object') {
      return { ok: false, error: 'Each team must be an object.' };
    }
    const team = rawTeam as Record<string, unknown>;
    if (!Array.isArray(team.players) || team.players.length !== 5) {
      return { ok: false, error: 'Each team must contain five players.' };
    }
    const seenRoles = new Set<Role>();
    const players: PendingMatchPlayer[] = [];
    for (const rawPlayer of team.players) {
      if (!rawPlayer || typeof rawPlayer !== 'object') {
        return { ok: false, error: 'Each player must be an object.' };
      }
      const player = rawPlayer as Record<string, unknown>;
      const role = player.role as Role;
      if (!coreRoles.includes(role) || seenRoles.has(role)) {
        return {
          ok: false,
          error: 'Each core role must appear once per team.',
        };
      }
      const participant = findSeedParticipant(player, seed.participants);
      if (!participant) {
        return {
          ok: false,
          error:
            'A submitted player is not part of the immutable draft roster.',
        };
      }
      const identity =
        participant.puuid || lobbyParticipantKey(participant.riotId);
      if (used.has(identity)) {
        return { ok: false, error: 'A player cannot appear more than once.' };
      }
      used.add(identity);
      seenRoles.add(role);
      players.push({
        role,
        displayName: participant.displayName,
        riotId: participant.riotId,
        puuid: participant.puuid,
      });
    }
    players.sort(
      (a, b) => coreRoles.indexOf(a.role) - coreRoles.indexOf(b.role),
    );
    teams.push({
      side: teamIndex === 0 ? 'blue' : 'red',
      name:
        typeof team.name === 'string' && team.name.trim()
          ? team.name.trim().slice(0, 80)
          : teamIndex === 0
            ? 'Blue Side'
            : 'Red Side',
      players,
    });
  }

  if (used.size !== 10) {
    return { ok: false, error: 'All ten draft participants are required.' };
  }
  return {
    ok: true,
    teams: teams as [PendingMatchTeam, PendingMatchTeam],
  };
}
