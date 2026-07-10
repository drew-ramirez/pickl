import { env } from '$env/dynamic/private';
import type { Collection, Document, IndexDescription, WithId } from 'mongodb';
import { getDatabase } from '../client';

export type DraftBoardSettings = {
  searchTerm?: string;
  roleFilter?: string;
  typeFilter?: string;
};

export interface DraftTeamDocument {
  id: string;
  name: string;
  slots: Record<string, string | null>;
}

export interface DraftBoardDocument extends Document {
  collectionId: string;
  teams: DraftTeamDocument[];
  settings?: DraftBoardSettings;
  tournamentId?: string | null;
  tournamentStageId?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DraftBoardPayload {
  teams: DraftTeamDocument[];
  settings?: DraftBoardSettings;
  tournamentId?: string | null;
  tournamentStageId?: string | null;
}

function getCollectionName(): string {
  return env.MONGODB_DRAFTS_COLLECTION || 'draft_boards';
}

const DRAFT_BOARD_INDEXES: IndexDescription[] = [
  { key: { collectionId: 1 }, name: 'draft_boards_collection', unique: true },
  {
    key: { collectionId: 1, tournamentId: 1, tournamentStageId: 1 },
    name: 'draft_boards_collection_tournament_stage',
  },
];

let draftBoardIndexesPromise: Promise<void> | null = null;

export async function ensureDraftBoardIndexes(): Promise<void> {
  if (!draftBoardIndexesPromise) {
    draftBoardIndexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<DraftBoardDocument>(getCollectionName())
          .createIndexes(DRAFT_BOARD_INDEXES),
      )
      .then(() => undefined)
      .catch((error) => {
        draftBoardIndexesPromise = null;
        throw error;
      });
  }

  return draftBoardIndexesPromise;
}

function scheduleDraftBoardIndexes(): void {
  void ensureDraftBoardIndexes().catch((error) => {
    console.warn(
      '[draft-board-repository] Failed to ensure MongoDB indexes',
      error,
    );
  });
}

async function getDraftBoardsCollection(): Promise<
  Collection<DraftBoardDocument>
> {
  const db = await getDatabase();
  scheduleDraftBoardIndexes();
  return db.collection<DraftBoardDocument>(getCollectionName());
}

export async function getDraftBoard(
  collectionId: string,
): Promise<WithId<DraftBoardDocument> | null> {
  const collection = await getDraftBoardsCollection();
  return collection.findOne({ collectionId });
}

export async function upsertDraftBoard(
  collectionId: string,
  payload: DraftBoardPayload,
): Promise<void> {
  const collection = await getDraftBoardsCollection();
  const now = new Date();

  await collection.updateOne(
    { collectionId },
    {
      $set: {
        collectionId,
        teams: payload.teams,
        settings: payload.settings,
        tournamentId: payload.tournamentId ?? null,
        tournamentStageId: payload.tournamentStageId ?? null,
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true },
  );
}
