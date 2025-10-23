import { env } from '$env/dynamic/private';
import type { Collection, Document, WithId } from 'mongodb';
import { getDatabase } from './client';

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

export interface UpsertTournamentPayload {
	tournamentId?: string;
	name: string;
	description?: string | null;
	slug?: string | null;
	stages?: TournamentStageInput[];
}

export interface TournamentSummary {
	collectionId: string;
	tournamentId: string;
	name: string;
	description?: string | null;
	slug?: string | null;
	stages: TournamentStageDocument[];
	createdAt?: Date;
	updatedAt?: Date;
}

function getCollectionName(): string {
	return env.MONGODB_TOURNAMENTS_COLLECTION || 'tournaments';
}

function normalizeSegment(value: string): string {
	return value
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

async function getTournamentsCollection(): Promise<Collection<TournamentDocument>> {
	const db = await getDatabase();
	return db.collection<TournamentDocument>(getCollectionName());
}

function normalizeStages(stages: TournamentStageInput[] | undefined): TournamentStageDocument[] {
	if (!Array.isArray(stages)) return [];

	return stages.map((stage, index) => ({
		stageId:
			typeof stage.stageId === 'string' && stage.stageId.trim().length
				? normalizeSegment(stage.stageId)
				: `stage-${index + 1}`,
		name: stage.name,
		format: stage.format,
		order: typeof stage.order === 'number' ? stage.order : index,
		description: stage.description ?? null
	}));
}

export async function listTournaments(collectionId: string): Promise<TournamentSummary[]> {
	const collection = await getTournamentsCollection();
	const cursor = collection.find({ collectionId }).sort({ createdAt: -1, name: 1 });
	const documents = (await cursor.toArray()) as WithId<TournamentDocument>[];

	return documents.map(({ _id, stages, ...rest }) => ({
		...rest,
		stages: (stages ?? []).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
	}));
}

export async function getTournament(
	collectionId: string,
	tournamentId: string
): Promise<TournamentSummary | null> {
	const collection = await getTournamentsCollection();
	const document = await collection.findOne({ collectionId, tournamentId });
	if (!document) return null;
	const { _id, stages, ...rest } = document;
	return {
		...rest,
		stages: (stages ?? []).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
	};
}

export async function upsertTournament(
	collectionId: string,
	payload: UpsertTournamentPayload
): Promise<TournamentSummary> {
	const collection = await getTournamentsCollection();
	const now = new Date();
	const providedId =
		typeof payload.tournamentId === 'string' && payload.tournamentId.trim().length
			? payload.tournamentId.trim()
			: null;
	const tournamentId = providedId ?? normalizeSegment(payload.name || `tournament-${Date.now()}`);
	const slug =
		typeof payload.slug === 'string' && payload.slug.trim().length
			? normalizeSegment(payload.slug)
			: normalizeSegment(`${collectionId}-${tournamentId}`);

	const stages = normalizeStages(payload.stages);
	const orderedStages = stages.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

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
		tournamentId,
		name: payload.name,
		description: payload.description ?? null,
		slug,
		stages: orderedStages,
		createdAt: now,
		updatedAt: now
	};
}
