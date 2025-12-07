import { env } from '$env/dynamic/private';
import type { Collection, Document, WithId } from 'mongodb';
import { getDatabase } from './client';
import type { StatsPageData } from '../stats/types';

export interface StatsSnapshotDocument extends Document {
	collectionId: string;
	scopeKey: string;
	data: StatsPageData;
	computedAt: Date;
	expiresAt: Date | null;
}

function getCollectionName(): string {
	return env.MONGODB_STATS_SNAPSHOTS_COLLECTION || 'stats_snapshots';
}

async function getSnapshotsCollection(): Promise<Collection<StatsSnapshotDocument>> {
	const db = await getDatabase();
	return db.collection<StatsSnapshotDocument>(getCollectionName());
}

export async function getStatsSnapshot(
	collectionId: string,
	scopeKey: string
): Promise<StatsSnapshotDocument | null> {
	const collection = await getSnapshotsCollection();
	const snapshot = await collection.findOne({ collectionId, scopeKey });
	return snapshot ?? null;
}

export async function saveStatsSnapshot(options: {
	collectionId: string;
	scopeKey: string;
	data: StatsPageData;
	ttlMs?: number | null;
}): Promise<StatsSnapshotDocument> {
	const collection = await getSnapshotsCollection();
	const now = new Date();
	const expiresAt =
		typeof options.ttlMs === 'number' && Number.isFinite(options.ttlMs) && options.ttlMs > 0
			? new Date(now.getTime() + options.ttlMs)
			: null;

	const result = await collection.findOneAndUpdate(
		{ collectionId: options.collectionId, scopeKey: options.scopeKey },
		{
			$set: {
				data: options.data,
				computedAt: now,
				expiresAt
			}
		},
		{ upsert: true, returnDocument: 'after' }
	);

	const value = result?.value;
	if (value) {
		return value as WithId<StatsSnapshotDocument>;
	}

	return {
		collectionId: options.collectionId,
		scopeKey: options.scopeKey,
		data: options.data,
		computedAt: now,
		expiresAt
	};
}
