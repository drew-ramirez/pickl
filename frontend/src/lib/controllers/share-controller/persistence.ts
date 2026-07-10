import type { Player, Role } from '$lib/types/player';
import type { Team } from '$lib/utils/teams';
import { createEmptyTeam } from '$lib/utils/teams';
import type { DraftSettings } from './filtering';

export type PersistedTeam = {
  id: string;
  name: string;
  slots: Record<string, string | null>;
};

export type DraftSnapshot = {
  teams?: unknown[] | null;
  settings?: DraftSettings | null;
  tournamentId?: string | null;
  tournamentStageId?: string | null;
};

type ResolvePlayer = (
  riotId: string | null | undefined,
  role: Role,
) => Player | null;

export function hydratePersistedTeams(
  payload: PersistedTeam[],
  resolvePlayer: ResolvePlayer,
  fallback: () => Team[],
): Team[] {
  if (!payload.length) return fallback();
  return payload.map((team, index) => {
    const base = createEmptyTeam(
      team.name ?? `Team ${index + 1}`,
      team.id ?? `team-${index + 1}`,
    );
    for (const [role, riotId] of Object.entries(team.slots ?? {})) {
      if (role in base.slots) {
        base.slots[role as Role] = resolvePlayer(riotId, role as Role);
      }
    }
    return base;
  });
}

export function hydrateIncomingTeams(
  payload: unknown[],
  resolvePlayer: ResolvePlayer,
  fallback: () => Team[],
): Team[] {
  const persisted: PersistedTeam[] = [];
  for (const item of payload) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Record<string, unknown>;
    const slots: Record<string, string | null> = {};
    const rawSlots =
      candidate.slots && typeof candidate.slots === 'object'
        ? candidate.slots
        : {};
    for (const [role, slotValue] of Object.entries(rawSlots)) {
      if (slotValue === null || typeof slotValue === 'string') {
        slots[role] = slotValue;
      } else if (slotValue && typeof slotValue === 'object') {
        const player = slotValue as Record<string, unknown>;
        slots[role] = typeof player.riotId === 'string' ? player.riotId : null;
      }
    }
    persisted.push({
      id:
        typeof candidate.id === 'string'
          ? candidate.id
          : `team-${persisted.length + 1}`,
      name:
        typeof candidate.name === 'string'
          ? candidate.name
          : `Team ${persisted.length + 1}`,
      slots,
    });
  }
  return hydratePersistedTeams(persisted, resolvePlayer, fallback);
}

export const serializeTeamsForPersistence = (teams: Team[]): PersistedTeam[] =>
  teams.map((team, index) => ({
    id: team.id || `team-${index + 1}`,
    name: team.name || `Team ${index + 1}`,
    slots: Object.fromEntries(
      (Object.keys(team.slots) as Role[]).map((role) => [
        role,
        team.slots[role]?.riotId ?? null,
      ]),
    ),
  }));

const draftUrl = (collectionId: string) =>
  `/api/collections/${collectionId}/draft`;

export async function loadDraftSnapshot(
  collectionId: string,
  fetcher: typeof fetch = fetch,
): Promise<DraftSnapshot | null> {
  try {
    const response = await fetcher(draftUrl(collectionId));
    if (!response.ok) return null;
    const result = (await response.json()) as { data?: DraftSnapshot | null };
    return result.data ?? null;
  } catch (error) {
    console.error('[draft-board] Failed to load roster', error);
    return null;
  }
}

export async function persistDraftSnapshot(
  collectionId: string,
  payload: DraftSnapshot,
  broadcast = false,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
  };
  if (broadcast) headers['x-draft-broadcast'] = '1';
  try {
    await fetcher(draftUrl(collectionId), {
      method: 'PUT',
      headers,
      body: JSON.stringify({ ...payload, broadcast }),
    });
  } catch (error) {
    console.error('[draft-board] Failed to save roster', error);
  }
}
