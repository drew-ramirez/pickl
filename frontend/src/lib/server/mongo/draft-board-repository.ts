import { env } from '$env/dynamic/private';
import type { Collection, Document, WithId } from 'mongodb';
import { getDatabase } from './client';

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

async function getDraftBoardsCollection(): Promise<Collection<DraftBoardDocument>> {
	const db = await getDatabase();
	return db.collection<DraftBoardDocument>(getCollectionName());
}

export async function getDraftBoard(
	collectionId: string
): Promise<WithId<DraftBoardDocument> | null> {
	const collection = await getDraftBoardsCollection();
	return collection.findOne({ collectionId });
}

export async function upsertDraftBoard(
	collectionId: string,
	payload: DraftBoardPayload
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
				updatedAt: now
			},
			$setOnInsert: {
				createdAt: now
			}
		},
		{ upsert: true }
	);
}
