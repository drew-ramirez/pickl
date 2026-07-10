import type { Player, Role } from '$lib/types/player';
import { teamPointTotal } from '$lib/utils/draft-page';
import type { InhouseBalanceResult } from '$lib/utils/inhouse-draft';
import { coreRoles, type Team } from '$lib/utils/teams';

export type InhouseSwapTarget = {
  teamIndex: number;
  role: Role;
};

export const inhousePlayerName = (player: {
  displayName?: string;
  twitchUsername?: string;
  riotId: string;
}) => player.displayName || player.twitchUsername || player.riotId;

export function buildInhouseMatchSummary(teams: Team[]) {
  const [blueTeam, redTeam] = teams;
  if (!blueTeam || !redTeam) return '';

  const lines = [
    `${blueTeam.name} vs ${redTeam.name}`,
    `${blueTeam.name}: ${teamPointTotal(blueTeam)} pts`,
    `${redTeam.name}: ${teamPointTotal(redTeam)} pts`,
    `Gap: ${Math.abs(teamPointTotal(blueTeam) - teamPointTotal(redTeam))}`,
    '',
    blueTeam.name,
  ];

  for (const role of coreRoles) {
    const player = blueTeam.slots[role] as
      | (Player & { displayName?: string })
      | null;
    lines.push(`${role}: ${player ? inhousePlayerName(player) : 'Open'}`);
  }

  lines.push('', redTeam.name);
  for (const role of coreRoles) {
    const player = redTeam.slots[role] as
      | (Player & { displayName?: string })
      | null;
    lines.push(`${role}: ${player ? inhousePlayerName(player) : 'Open'}`);
  }

  return lines.join('\n');
}

export function swapInhousePlayersInTeams(
  current: Team[],
  source: InhouseSwapTarget,
  target: InhouseSwapTarget,
) {
  if (current.length < 2) return current;
  const next = current.map((team) => ({
    ...team,
    slots: { ...team.slots },
  }));
  const sourceTeam = next[source.teamIndex];
  const targetTeam = next[target.teamIndex];
  if (!sourceTeam || !targetTeam) return current;

  const sourcePlayer = sourceTeam.slots[source.role] ?? null;
  const targetPlayer = targetTeam.slots[target.role] ?? null;

  if (!sourcePlayer || !targetPlayer) return current;
  sourceTeam.slots[source.role] = targetPlayer;
  targetTeam.slots[target.role] = sourcePlayer;
  return next;
}

export function buildInhouseBalanceSummaryForTeams(
  teams: Team[],
  variationIndex: number,
  variationCount: number,
): InhouseBalanceResult {
  const nextTeams = teams.slice(0, 2);
  if (nextTeams.length < 2) {
    return {
      ok: false,
      teams: nextTeams,
      totals: [0, 0],
      pointGap: 0,
      warnings: [],
      variationIndex,
      variationCount,
    };
  }

  return {
    ok: true,
    teams: nextTeams,
    totals: [teamPointTotal(nextTeams[0]), teamPointTotal(nextTeams[1])],
    pointGap: Math.abs(
      teamPointTotal(nextTeams[0]) - teamPointTotal(nextTeams[1]),
    ),
    warnings: [],
    variationIndex,
    variationCount,
  };
}
