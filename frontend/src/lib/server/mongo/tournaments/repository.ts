import { env } from '$env/dynamic/private';
import type { Collection, Document, IndexDescription, WithId } from 'mongodb';
import { getDatabase } from '../client';
import { bumpCacheDomainVersionLater } from '../../cache';
import { enrichTournamentTeams } from '$lib/server/riot/profile-sync';

export type TournamentStageFormat =
  | 'swiss'
  | 'single-elim'
  | 'double-elim'
  | 'round-robin'
  | 'custom'
  | 'pickup'
  | 'pickup-season';

export interface TournamentStageDocument {
  stageId: string;
  name: string;
  format?: TournamentStageFormat;
  order?: number;
  description?: string | null;
}

export interface TournamentDocument extends Document {
  collectionId: string;
  tournamentId: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  stages?: TournamentStageDocument[];
  teams?: TournamentTeamDocument[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface TournamentStageInput {
  stageId?: string;
  name: string;
  format?: TournamentStageFormat;
  order?: number;
  description?: string | null;
}

export interface TournamentTeamPlayer {
  role: string;
  riotId: string | null;
  twitchUsername: string | null;
  puuid?: string | null;
  profileIconId?: number | null;
  summonerName?: string | null;
  tagLine?: string | null;
  lastSyncedAt?: Date | null;
}

export interface TournamentTeamPlayerInput {
  role?: string;
  riotId?: string | null;
  twitchUsername?: string | null;
  puuid?: string | null;
  profileIconId?: number | null;
  summonerName?: string | null;
  tagLine?: string | null;
  lastSyncedAt?: Date | string | null;
}

export interface TournamentTeamDocument {
  id: string;
  name: string;
  players: TournamentTeamPlayer[];
}

export interface TournamentTeamInput {
  id: string;
  name: string;
  players?: TournamentTeamPlayerInput[];
}

export interface UpsertTournamentPayload {
  tournamentId?: string;
  name: string;
  description?: string | null;
  slug?: string | null;
  stages?: TournamentStageInput[];
  teams?: TournamentTeamInput[];
}

export interface TournamentSummary {
  collectionId: string;
  tournamentId: string;
  name: string;
  description?: string | null;
  slug?: string | null;
  stages: TournamentStageDocument[];
  teams: TournamentTeamDocument[];
  createdAt?: Date;
  updatedAt?: Date;
}

function getCollectionName(): string {
  return env.MONGODB_TOURNAMENTS_COLLECTION || 'tournaments';
}

const TOURNAMENT_INDEXES: IndexDescription[] = [
  {
    key: { collectionId: 1, tournamentId: 1 },
    name: 'tournaments_collection_tournament',
    unique: true,
  },
  {
    key: { collectionId: 1, createdAt: -1, name: 1 },
    name: 'tournaments_collection_created',
  },
  { key: { collectionId: 1, slug: 1 }, name: 'tournaments_collection_slug' },
];

let tournamentIndexesPromise: Promise<void> | null = null;

export async function ensureTournamentIndexes(): Promise<void> {
  if (!tournamentIndexesPromise) {
    tournamentIndexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<TournamentDocument>(getCollectionName())
          .createIndexes(TOURNAMENT_INDEXES),
      )
      .then(() => undefined)
      .catch((error) => {
        tournamentIndexesPromise = null;
        throw error;
      });
  }

  return tournamentIndexesPromise;
}

function scheduleTournamentIndexes(): void {
  void ensureTournamentIndexes().catch((error) => {
    console.warn(
      '[tournaments-repository] Failed to ensure MongoDB indexes',
      error,
    );
  });
}

function normalizeSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function getTournamentsCollection(): Promise<
  Collection<TournamentDocument>
> {
  const db = await getDatabase();
  scheduleTournamentIndexes();
  return db.collection<TournamentDocument>(getCollectionName());
}

function normalizeStages(
  stages: TournamentStageInput[] | undefined,
): TournamentStageDocument[] {
  if (!Array.isArray(stages)) return [];

  return stages.map((stage, index) => ({
    stageId:
      typeof stage.stageId === 'string' && stage.stageId.trim().length
        ? normalizeSegment(stage.stageId)
        : `stage-${index + 1}`,
    name: stage.name,
    format: stage.format,
    order: typeof stage.order === 'number' ? stage.order : index,
    description: stage.description ?? null,
  }));
}

function normalizeTeams(
  teams: TournamentTeamInput[] | undefined,
  previousTeams: TournamentTeamDocument[] | null | undefined,
): TournamentTeamDocument[] {
  if (!Array.isArray(teams)) return [];

  const normalized: TournamentTeamDocument[] = [];

  for (const team of teams) {
    if (!team || typeof team !== 'object') continue;
    const id =
      typeof team.id === 'string' && team.id.trim().length
        ? team.id.trim()
        : null;
    const name =
      typeof team.name === 'string' && team.name.trim().length
        ? team.name.trim()
        : null;
    if (!id || !name) continue;

    const previousTeam = previousTeams?.find((entry) => entry.id === id);
    const seenRoles = new Set<string>();
    const players: TournamentTeamPlayer[] = [];

    if (Array.isArray(team.players)) {
      for (const player of team.players) {
        if (!player || typeof player !== 'object') continue;
        const role =
          typeof player.role === 'string' && player.role.trim().length
            ? player.role.trim()
            : null;
        if (!role || seenRoles.has(role)) continue;
        seenRoles.add(role);

        const riotId =
          typeof player.riotId === 'string' && player.riotId.trim().length
            ? player.riotId.trim()
            : null;
        const twitchUsername =
          typeof player.twitchUsername === 'string' &&
          player.twitchUsername.trim().length
            ? player.twitchUsername.trim()
            : null;

        const previousPlayer = previousTeam?.players?.find(
          (existing) => existing.role === role,
        );
        let lastSyncedAt: Date | null = null;
        if (player.lastSyncedAt instanceof Date) {
          lastSyncedAt = player.lastSyncedAt;
        } else if (typeof player.lastSyncedAt === 'string') {
          const parsed = new Date(player.lastSyncedAt);
          if (!Number.isNaN(parsed.getTime())) {
            lastSyncedAt = parsed;
          }
        } else if (previousPlayer?.lastSyncedAt instanceof Date) {
          lastSyncedAt = previousPlayer.lastSyncedAt;
        } else if (previousPlayer?.lastSyncedAt) {
          const parsedPrev = new Date(previousPlayer.lastSyncedAt);
          if (!Number.isNaN(parsedPrev.getTime())) {
            lastSyncedAt = parsedPrev;
          }
        }

        players.push({
          role,
          riotId,
          twitchUsername,
          puuid:
            typeof player.puuid === 'string' && player.puuid.trim().length
              ? player.puuid.trim()
              : (previousPlayer?.puuid ?? null),
          profileIconId:
            typeof player.profileIconId === 'number' &&
            Number.isFinite(player.profileIconId)
              ? player.profileIconId
              : (previousPlayer?.profileIconId ?? null),
          summonerName:
            typeof player.summonerName === 'string' &&
            player.summonerName.trim().length
              ? player.summonerName.trim()
              : (previousPlayer?.summonerName ?? null),
          tagLine:
            typeof player.tagLine === 'string' && player.tagLine.trim().length
              ? player.tagLine.trim()
              : (previousPlayer?.tagLine ?? null),
          lastSyncedAt,
        });
      }
    }

    normalized.push({
      id,
      name,
      players,
    });
  }

  return normalized;
}

export async function listTournaments(
  collectionId: string,
): Promise<TournamentSummary[]> {
  const collection = await getTournamentsCollection();
  const cursor = collection
    .find({ collectionId })
    .sort({ createdAt: -1, name: 1 });
  const documents = (await cursor.toArray()) as WithId<TournamentDocument>[];

  return documents.map(({ _id, stages, teams, ...rest }) => ({
    ...rest,
    stages: (stages ?? [])
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    teams: teams ?? [],
  }));
}

export async function getTournament(
  collectionId: string,
  tournamentId: string,
): Promise<TournamentSummary | null> {
  const collection = await getTournamentsCollection();
  const document = await collection.findOne({ collectionId, tournamentId });
  if (!document) return null;
  const { _id, stages, teams, ...rest } = document;
  return {
    ...rest,
    stages: (stages ?? [])
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    teams: teams ?? [],
  };
}

export async function upsertTournament(
  collectionId: string,
  payload: UpsertTournamentPayload,
): Promise<TournamentSummary> {
  const collection = await getTournamentsCollection();
  const now = new Date();
  const providedId =
    typeof payload.tournamentId === 'string' &&
    payload.tournamentId.trim().length
      ? payload.tournamentId.trim()
      : null;
  const tournamentId =
    providedId ?? normalizeSegment(payload.name || `tournament-${Date.now()}`);
  const slug =
    typeof payload.slug === 'string' && payload.slug.trim().length
      ? normalizeSegment(payload.slug)
      : normalizeSegment(`${collectionId}-${tournamentId}`);

  const existing = await collection.findOne({
    collectionId,
    tournamentId,
  });

  const stages = normalizeStages(payload.stages);
  const orderedStages = stages
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const normalizedTeams = normalizeTeams(payload.teams, existing?.teams);
  const teams = await enrichTournamentTeams(normalizedTeams);

  await collection.updateOne(
    { collectionId, tournamentId },
    {
      $set: {
        collectionId,
        tournamentId,
        name: payload.name,
        description: payload.description ?? null,
        slug,
        stages: orderedStages,
        teams,
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true },
  );

  bumpCacheDomainVersionLater('collection', [
    collectionId.trim().toLowerCase(),
  ]);
  bumpCacheDomainVersionLater('pickems', [
    collectionId.trim().toLowerCase(),
    tournamentId,
  ]);

  return {
    collectionId,
    tournamentId,
    name: payload.name,
    description: payload.description ?? null,
    slug,
    stages: orderedStages,
    teams,
    createdAt: now,
    updatedAt: now,
  };
}
