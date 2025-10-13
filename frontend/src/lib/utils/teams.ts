import type { Player } from '$lib/types/player';
import type { Role } from '$lib/types/player';

export type Team = {
  id: string;
  name: string;
  slots: Record<Role, Player | null>;
};

export const coreRoles: Role[] = ['Top', 'Jungle', 'Middle', 'Bot', 'Support'];

export const createEmptyTeam = (name: string, id: string): Team => ({
  id,
  name,
  slots: { Top: null, Jungle: null, Middle: null, Bot: null, Support: null, 'N/A': null }
});

export const initialTeams = (): Team[] => [
  createEmptyTeam('Team 1', 'team-1'),
  createEmptyTeam('Team 2', 'team-2')
];

export const rosterExport = (teams: Team[]) =>
  JSON.stringify(
    teams.map((t) => ({
      name: t.name,
      roster: coreRoles.map((r) => ({
        role: r,
        player: t.slots[r]?.twitchUsername ?? null,
        riotId: t.slots[r]?.riotId ?? null
      }))
    })),
    null,
    2
  );