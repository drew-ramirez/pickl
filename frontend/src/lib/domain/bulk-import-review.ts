import { isUnresolvedPlayerName, playerNameKey } from './player-names';

export const NO_BAN_RESOLUTION = '__NO_BAN__';

export type BulkReviewSide = 'Blue Side' | 'Red Side';

export type BulkReviewCandidate = {
  championId?: string;
  displayName: string;
  score?: number | null;
};

export type BulkReviewSlot = {
  kind: 'ban' | 'player';
  side: BulkReviewSide;
  slot: number;
  reviewName?: boolean;
  reviewChampion?: boolean;
  status?: string | null;
  reason?: string | null;
  score?: number | null;
  margin?: number | null;
  bbox?: number[] | null;
  candidates?: BulkReviewCandidate[];
};

export type BulkReviewPlayerResolution = {
  summoner: string;
  champion: string;
};

export type BulkReviewResolutions = {
  bans: Record<string, string>;
  players: Record<string, BulkReviewPlayerResolution>;
};

export type BulkReviewCandidatePlayer = Record<string, unknown> & {
  summoner?: string;
  champion?: string | null;
};

export type BulkReviewCandidateTeam = Record<string, unknown> & {
  name?: string;
  bans?: Array<string | null>;
  players?: BulkReviewCandidatePlayer[];
};

export type BulkReviewCandidatePayload = Record<string, unknown> & {
  slug?: string;
  collectionId?: string;
  meta: Record<string, unknown>;
  teams: BulkReviewCandidateTeam[];
};

export function reviewFieldKey(
  slot: Pick<BulkReviewSlot, 'kind' | 'side' | 'slot'>,
): string {
  return `${slot.kind}:${slot.side === 'Blue Side' ? 'blue' : 'red'}:${slot.slot}`;
}

function fieldLabel(slot: BulkReviewSlot): string {
  const subject = slot.kind === 'ban' ? 'ban' : 'player';
  return `${slot.side} ${subject} ${slot.slot + 1}`;
}

function cleanResolution(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 80) : '';
}

export function validateBulkReviewResolutions(
  reviewSlots: BulkReviewSlot[],
  resolutions: BulkReviewResolutions,
): string[] {
  const errors: string[] = [];
  for (const slot of reviewSlots) {
    const key = reviewFieldKey(slot);
    if (slot.kind === 'ban') {
      if (!cleanResolution(resolutions.bans[key])) {
        errors.push(`Choose a result for ${fieldLabel(slot)}.`);
      }
      continue;
    }

    const player = resolutions.players[key];
    if (
      slot.reviewName &&
      isUnresolvedPlayerName(cleanResolution(player?.summoner))
    ) {
      errors.push(`Confirm the ${fieldLabel(slot)} name.`);
    }
    if (slot.reviewChampion && !cleanResolution(player?.champion)) {
      errors.push(`Choose the ${fieldLabel(slot)} champion.`);
    }
  }
  return errors;
}

function teamForSide(
  teams: BulkReviewCandidateTeam[],
  side: BulkReviewSide,
): BulkReviewCandidateTeam {
  const team = teams.find((candidate) => candidate.name === side);
  if (!team) throw new Error(`Candidate payload is missing ${side}.`);
  return team;
}

export function applyBulkReviewResolutions(
  candidatePayload: BulkReviewCandidatePayload,
  reviewSlots: BulkReviewSlot[],
  resolutions: BulkReviewResolutions,
): BulkReviewCandidatePayload {
  const validationErrors = validateBulkReviewResolutions(
    reviewSlots,
    resolutions,
  );
  if (validationErrors.length) throw new Error(validationErrors[0]);

  const payload = structuredClone(candidatePayload);
  for (const slot of reviewSlots) {
    if (!Number.isInteger(slot.slot) || slot.slot < 0 || slot.slot > 4) {
      throw new Error('Review slot must be between 0 and 4.');
    }
    const key = reviewFieldKey(slot);
    const team = teamForSide(payload.teams, slot.side);
    if (slot.kind === 'ban') {
      const bans = Array.isArray(team.bans)
        ? [...team.bans].slice(0, 5)
        : Array<string | null>(5).fill(null);
      while (bans.length < 5) bans.push(null);
      const choice = cleanResolution(resolutions.bans[key]);
      bans[slot.slot] = choice === NO_BAN_RESOLUTION ? null : choice;
      team.bans = bans;
      continue;
    }

    const players = Array.isArray(team.players) ? team.players : [];
    const player = players[slot.slot];
    if (!player)
      throw new Error(`Candidate payload is missing ${fieldLabel(slot)}.`);
    const resolution = resolutions.players[key];
    if (slot.reviewName) {
      player.summoner = cleanResolution(resolution?.summoner);
      player.nameReviewStatus = 'reviewed';
    }
    if (slot.reviewChampion) {
      player.champion = cleanResolution(resolution?.champion);
    }
  }

  const names = new Set<string>();
  for (const team of payload.teams) {
    for (const player of team.players ?? []) {
      if (
        isUnresolvedPlayerName(player.summoner) ||
        player.nameReviewStatus === 'pending_review'
      ) {
        throw new Error(
          'Confirm every player name before publishing this game.',
        );
      }
      const key = playerNameKey(player.summoner);
      if (names.has(key))
        throw new Error(
          'The same player name cannot occupy two rows. Use full Riot IDs to distinguish players.',
        );
      names.add(key);
    }
  }
  payload.importReviewStatus = 'approved';
  return payload;
}
