import { env } from '$env/dynamic/private';
import { ObjectId, type Collection, type Document, type Filter, type WithId } from 'mongodb';
import { getDatabase } from './client';

export interface CollectionDocument extends Document {
	collectionId: string;
	name: string;
	slug?: string | null;
	description?: string | null;
	createdAt?: Date;
	updatedAt?: Date;
}

export interface UpsertCollectionPayload {
	collectionId?: string;
	name: string;
	description?: string | null;
	slug?: string | null;
}

export interface CollectionSummary {
	collectionId: string;
	name: string;
	description?: string | null;
	slug?: string | null;
	createdAt?: Date;
	updatedAt?: Date;
}

function getCollectionName(): string {
	return env.MONGODB_COLLECTIONS_COLLECTION || 'collections';
}

function normalizeSegment(value: string): string {
	return value
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

async function getCollectionsCollection(): Promise<Collection<CollectionDocument>> {
	const db = await getDatabase();
	return db.collection<CollectionDocument>(getCollectionName());
}

export async function listCollections(
	filter: Filter<CollectionDocument> = {}
): Promise<CollectionSummary[]> {
	const collection = await getCollectionsCollection();
	const cursor = collection.find(filter).sort({ createdAt: -1, name: 1 });
	const documents = (await cursor.toArray()) as WithId<CollectionDocument>[];

	return documents.map(({ _id, ...rest }) => ({
		...rest
	}));
}

export async function getCollectionById(collectionId: string): Promise<CollectionSummary | null> {
	const collection = await getCollectionsCollection();
	const document = await collection.findOne({ collectionId });
	if (!document) return null;
	const { _id, ...rest } = document;
	return rest;
}

export async function getCollectionBySlug(slug: string): Promise<CollectionSummary | null> {
	const collection = await getCollectionsCollection();
	const document = await collection.findOne({ slug });
	if (!document) return null;
	const { _id, ...rest } = document;
	return rest;
}

export async function upsertCollection(
	payload: UpsertCollectionPayload
): Promise<CollectionSummary> {
	const collection = await getCollectionsCollection();
	const now = new Date();
	const providedId =
		typeof payload.collectionId === 'string' && payload.collectionId.trim().length
			? payload.collectionId.trim()
			: null;
	const collectionId = providedId ?? normalizeSegment(payload.name || `collection-${Date.now()}`);
	const slug =
		typeof payload.slug === 'string' && payload.slug.trim().length
			? normalizeSegment(payload.slug)
			: normalizeSegment(collectionId);

	await collection.updateOne(
		{ collectionId },
		{
			$set: {
				collectionId,
				name: payload.name,
				description: payload.description ?? null,
				slug,
				updatedAt: now
			},
			$setOnInsert: {
				createdAt: now
			}
		},
		{ upsert: true }
	);

	return {
		collectionId,
		name: payload.name,
		description: payload.description ?? null,
		slug,
		createdAt: now,
		updatedAt: now
	};
}
