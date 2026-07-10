import type { Player, Role } from '$lib/types/player';
import { draftRankScore, serpentineOrder } from './filtering';
import {
  coreRoles,
  createEmptyTeam,
  initialTeams,
  type Team,
} from '$lib/utils/teams';
import { lobbyIdentityKey } from '$lib/utils/inhouse-draft';

export type TournamentDraftOptions = { initialTeams?: Team[] };

const cloneTeam = (team: Team, index: number): Team => {
  const base = createEmptyTeam(
    team.name ?? `Team ${index + 1}`,
    team.id ?? `team-${index + 1}`,
  );
  for (const role of Object.keys(base.slots) as Role[]) {
    base.slots[role] = team.slots?.[role] ?? null;
  }
  return base;
};

export function buildInitialTournamentTeams(
  options?: TournamentDraftOptions,
): Team[] {
  return options?.initialTeams?.length
    ? options.initialTeams.map(cloneTeam)
    : initialTeams();
}

export function assignTournamentSlot(
  current: Team[],
  teamIndex: number,
  role: Role,
  player: Player | null,
): Team[] {
  return current.map((team, index) => {
    let slots = team.slots;
    let changed = false;
    if (player) {
      for (const slotRole of Object.keys(slots) as Role[]) {
        if (
          slots[slotRole]?.riotId &&
          lobbyIdentityKey(slots[slotRole]!.riotId) ===
            lobbyIdentityKey(player.riotId) &&
          (index !== teamIndex || slotRole !== role)
        ) {
          slots = { ...slots, [slotRole]: null };
          changed = true;
        }
      }
    }
    if (index === teamIndex) {
      const currentPlayer = slots[role];
      if (
        player &&
        (!currentPlayer?.riotId ||
          lobbyIdentityKey(currentPlayer.riotId) !==
            lobbyIdentityKey(player.riotId))
      ) {
        slots = { ...slots, [role]: player };
        changed = true;
      } else if (!player && currentPlayer) {
        slots = { ...slots, [role]: null };
        changed = true;
      }
    }
    return changed ? { ...team, slots } : team;
  });
}

export function addTournamentTeam(
  teams: Team[],
  name?: string,
  now = Date.now(),
): Team[] {
  const taken = new Set<number>();
  for (const team of teams) {
    const match = /^Team\s+(\d+)$/i.exec(team.name ?? '');
    const number = match ? Number(match[1]) : 0;
    if (number > 0) taken.add(number);
  }
  let nextNumber = 1;
  while (taken.has(nextNumber)) nextNumber += 1;
  return [
    ...teams,
    createEmptyTeam(name ?? `Team ${nextNumber}`, `team-${nextNumber}-${now}`),
  ];
}

export const removeTournamentTeam = (teams: Team[], index: number): Team[] =>
  teams.length <= 1
    ? teams
    : teams.filter((_, teamIndex) => teamIndex !== index);

export function renameTournamentTeam(
  teams: Team[],
  index: number,
  nextName: string,
): Team[] {
  return teams.map((team, teamIndex) =>
    teamIndex === index && nextName ? { ...team, name: nextName } : team,
  );
}

export function autoBalanceTournamentTeams(
  teams: Team[],
  players: Player[],
  random: () => number = Math.random,
): Team[] {
  if (!teams.length) return teams;
  const uniquePlayers = new Map<string, Player>();
  for (const player of players) {
    const riotId = player.riotId?.toLowerCase();
    if (riotId) uniquePlayers.set(riotId, player);
  }
  const poolByRole = Object.fromEntries(
    coreRoles.map((role) => [role, [] as Player[]]),
  ) as Record<Role, Player[]>;
  for (const candidate of uniquePlayers.values()) {
    if (coreRoles.includes(candidate.primaryRole)) {
      poolByRole[candidate.primaryRole].push(candidate);
    }
  }
  const balanced = teams.map((team, index) => ({
    ...team,
    slots: createEmptyTeam(
      team.name ?? `Team ${index + 1}`,
      team.id ?? `team-${index + 1}`,
    ).slots,
  }));
  const order = serpentineOrder(balanced.length);
  const used = new Set<string>();
  for (const role of coreRoles) {
    const scored = poolByRole[role]
      .map((player) => ({
        player,
        score: draftRankScore(player) + random() * 0.3,
      }))
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.player);
    let assignIndex = 0;
    for (const player of scored) {
      if (assignIndex >= balanced.length) break;
      const key = player.riotId.toLowerCase();
      if (used.has(key)) continue;
      const team = balanced[order[assignIndex] ?? assignIndex];
      if (!team) continue;
      team.slots[role] = player;
      used.add(key);
      assignIndex += 1;
    }
  }
  return balanced;
}
