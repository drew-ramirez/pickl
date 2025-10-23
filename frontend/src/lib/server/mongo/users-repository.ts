import { env } from '$env/dynamic/private';
import type { Collection, Document, WithId } from 'mongodb';
import { getDatabase } from './client';

export interface UserDocument extends Document {
	userId: string;
	username: string;
	discriminator?: string | null;
	globalName?: string | null;
	avatar?: string | null;
	email?: string | null;
	collections?: string[];
	pickems?: Record<string, unknown>;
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
	pickems?: Record<string, unknown>;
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

export async function upsertDiscordUser(payload: UpsertDiscordUserPayload): Promise<UserDocument> {
	const collection = await getUsersCollection();
	const now = new Date();
	const collections = normalizeCollections(payload.collections);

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

	if (payload.pickems) {
		(update.$set as Record<string, unknown>).pickems = payload.pickems;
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
		pickems: payload.pickems ?? {},
		createdAt: now,
		updatedAt: now,
		lastLoginAt: now
	};
}
