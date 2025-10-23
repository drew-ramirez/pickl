import { env } from '$env/dynamic/private';
import type { Collection, Document, WithId } from 'mongodb';
import { getDatabase } from './client';
import type {
	UserCollectionPickems,
	UserPickems,
	UserStagePickRecord,
	UserTournamentPickems
} from '$lib/types/pickems';

export interface UserDocument extends Document {
	userId: string;
	username: string;
	discriminator?: string | null;
	globalName?: string | null;
	avatar?: string | null;
	email?: string | null;
	collections?: string[];
	pickems?: UserPickems;
	createdAt?: Date;
	updatedAt?: Date;
	lastLoginAt?: Date;
}

export interface UpsertDiscordUserPayload {
	userId: string;
	username: string;
	discriminator?: string | null;
	globalName?: string | null;
	avatar?: string | null;
	email?: string | null;
	collections?: string[];
	pickems?: UserPickems;
}

function getCollectionName(): string {
	return env.MONGODB_USERS_COLLECTION || 'users';
}

async function getUsersCollection(): Promise<Collection<UserDocument>> {
	const db = await getDatabase();
	return db.collection<UserDocument>(getCollectionName());
}

function normalizeCollections(collections: string[] | undefined): string[] {
	if (!Array.isArray(collections)) return [];
	return Array.from(
		new Set(
			collections
				.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
				.map((value) => value.trim())
		)
	);
}

export async function getUserById(userId: string): Promise<UserDocument | null> {
	const collection = await getUsersCollection();
	const document = await collection.findOne({ userId });
	return document ?? null;
}

function normalizePickems(data?: UserPickems): UserPickems | undefined {
	if (!data) return undefined;
	if (!Array.isArray(data)) return [];

	const sanitizedCollections: UserCollectionPickems[] = [];

	for (const entry of data) {
		if (!entry || typeof entry !== 'object') continue;
		const { collectionId, tournaments } = entry as UserCollectionPickems;
		if (typeof collectionId !== 'string' || !collectionId.trim().length) continue;

		const sanitizedTournaments: UserTournamentPickems[] = [];
		if (Array.isArray(tournaments)) {
			for (const tournament of tournaments) {
				if (!tournament || typeof tournament !== 'object') continue;
				const { tournamentId } = tournament as UserTournamentPickems;
				if (typeof tournamentId !== 'string' || !tournamentId.trim().length) continue;

				const sanitizedStages: UserStagePickRecord[] = [];
				if (Array.isArray(tournament.stages)) {
					for (const stage of tournament.stages) {
						if (!stage || typeof stage !== 'object') continue;
						const { stageId, picks, lastUpdatedAt } = stage as UserStagePickRecord;
						if (
							typeof stageId !== 'string' ||
							!stageId.trim().length ||
							!Array.isArray(picks) ||
							typeof lastUpdatedAt !== 'string'
						) {
							continue;
						}
						sanitizedStages.push({ stageId, picks, lastUpdatedAt });
					}
				}

				sanitizedTournaments.push({
					tournamentId,
					crystalBall: tournament.crystalBall
						? {
								answers: Array.isArray(tournament.crystalBall.answers)
									? tournament.crystalBall.answers
									: [],
								version: tournament.crystalBall.version ?? 1,
								lastUpdatedAt:
									tournament.crystalBall.lastUpdatedAt ?? new Date().toISOString()
							}
						: undefined,
					stages: sanitizedStages.length ? sanitizedStages : undefined
				});
			}
		}

		sanitizedCollections.push({
			collectionId,
			tournaments: sanitizedTournaments
		});
	}

	return sanitizedCollections;
}

export async function upsertDiscordUser(payload: UpsertDiscordUserPayload): Promise<UserDocument> {
	const collection = await getUsersCollection();
	const now = new Date();
	const collections = normalizeCollections(payload.collections);
	const pickems = normalizePickems(payload.pickems);

	const update: Record<string, unknown> = {
		$set: {
			username: payload.username,
			discriminator: payload.discriminator ?? null,
			globalName: payload.globalName ?? null,
			avatar: payload.avatar ?? null,
			email: payload.email ?? null,
			collections,
			updatedAt: now,
			lastLoginAt: now
		},
		$setOnInsert: {
			userId: payload.userId,
			createdAt: now
		}
	};

	if (pickems) {
		(update.$set as Record<string, unknown>).pickems = pickems;
	}

	const result = await collection.findOneAndUpdate({ userId: payload.userId }, update, {
		upsert: true,
		returnDocument: 'after'
	});

	if (result.value) {
		return result.value as WithId<UserDocument>;
	}

	return {
		userId: payload.userId,
		username: payload.username,
		discriminator: payload.discriminator ?? null,
		globalName: payload.globalName ?? null,
		avatar: payload.avatar ?? null,
		email: payload.email ?? null,
		collections,
		pickems: pickems ?? [],
		createdAt: now,
		updatedAt: now,
		lastLoginAt: now
	};
}
