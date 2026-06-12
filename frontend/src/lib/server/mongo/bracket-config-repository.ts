import { env } from '$env/dynamic/private';
import type { Collection, Document, WithId } from 'mongodb';
import { getDatabase } from './client';

export type BracketConfigSource = 'auto' | 'manual';

export interface FirstRoundMatchupDocument {
	matchId: string;
	teamAId: string | null;
	teamBId: string | null;
}

type SeriesId = 'bo1' | 'bo3' | 'bo5';

export interface BracketConfigDocument extends Document {
	collectionId: string;
	tournamentId: string;
	stageId: string | null;
	source: BracketConfigSource;
	firstRound: FirstRoundMatchupDocument[];
	bestOfByRound?: Record<string, SeriesId>;
	createdAt: Date;
	updatedAt: Date;
}

export interface BracketConfigSummary {
	collectionId: string;
	tournamentId: string;
	stageId: string | null;
	source: BracketConfigSource;
	firstRound: FirstRoundMatchupDocument[];
	bestOfByRound?: Record<string, SeriesId>;
	createdAt: Date;
	updatedAt: Date;
}

export type FirstRoundMatchupInput = Array<{
	matchId: string;
	teamAId?: string | null;
	teamBId?: string | null;
}>;

function getCollectionName(): string {
	return env.MONGODB_BRACKET_CONFIGS_COLLECTION || 'bracket_configs';
}

async function getBracketConfigsCollection(): Promise<Collection<BracketConfigDocument>> {
	const db = await getDatabase();
	return db.collection<BracketConfigDocument>(getCollectionName());
}

function normalizeStageId(stageId?: string | null): string | null {
	if (typeof stageId !== 'string') return null;
	const trimmed = stageId.trim();
	return trimmed.length ? trimmed : null;
}

function normalizeTeamId(value: string | null | undefined): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed.length) return null;
	if (trimmed.toUpperCase() === 'BYE') return null;
	return trimmed;
}

function normalizeMatchups(matchups: FirstRoundMatchupInput): FirstRoundMatchupDocument[] {
	const normalized: FirstRoundMatchupDocument[] = [];
	const seen = new Set<string>();

	for (const entry of matchups) {
		if (!entry || typeof entry !== 'object') continue;
		if (typeof entry.matchId !== 'string' || !entry.matchId.trim().length) continue;
		const matchId = entry.matchId.trim();
		if (seen.has(matchId)) continue;
		seen.add(matchId);

		normalized.push({
			matchId,
			teamAId: normalizeTeamId(entry.teamAId),
			teamBId: normalizeTeamId(entry.teamBId)
		});
	}

	return normalized;
}

const allowedSeries: SeriesId[] = ['bo1', 'bo3', 'bo5'];

function normalizeBestOfByRound(
	input?: Record<string | number, unknown> | null
): Record<string, SeriesId> | undefined {
	if (!input || typeof input !== 'object') return undefined;
	const entries = Object.entries(input);
	if (!entries.length) return undefined;
	const normalized: Record<string, SeriesId> = {};
	for (const [roundKey, value] of entries) {
		const round = Number(roundKey);
		if (!Number.isFinite(round) || round <= 0) continue;
		if (typeof value !== 'string') continue;
		const lower = value.toLowerCase();
		if (!allowedSeries.includes(lower as SeriesId)) continue;
		normalized[String(round)] = lower as SeriesId;
	}
	return Object.keys(normalized).length ? normalized : undefined;
}

function withoutMongoId(document: WithId<BracketConfigDocument>): BracketConfigSummary {
	const { _id, ...rest } = document;
	return rest;
}

export async function getFirstRoundConfig(
	collectionId: string,
	tournamentId: string,
	stageId?: string | null
): Promise<BracketConfigSummary | null> {
	const collection = await getBracketConfigsCollection();
	const document = await collection.findOne({
		collectionId,
		tournamentId,
		stageId: normalizeStageId(stageId)
	});
	return document ? withoutMongoId(document) : null;
}

export async function saveFirstRoundConfig(
	collectionId: string,
	tournamentId: string,
	stageId: string | null | undefined,
	matchups: FirstRoundMatchupInput,
	options?: {
		source?: BracketConfigSource;
		allowOverwrite?: boolean;
		bestOfByRound?: Record<string | number, unknown> | null;
	}
): Promise<BracketConfigSummary | null> {
	const normalized = normalizeMatchups(matchups);
	if (!normalized.length) return null;
	const normalizedBestOf = normalizeBestOfByRound(options?.bestOfByRound);

	const collection = await getBracketConfigsCollection();
	const normalizedStage = normalizeStageId(stageId);
	const filter = { collectionId, tournamentId, stageId: normalizedStage };

	if (options?.allowOverwrite === false) {
		const existing = await collection.findOne(filter);
		if (existing) return withoutMongoId(existing);
	}

	const now = new Date();
	const source: BracketConfigSource = options?.source ?? 'manual';

	const setPayload: Record<string, unknown> = {
		collectionId,
		tournamentId,
		stageId: normalizedStage,
		source,
		firstRound: normalized,
		updatedAt: now
	};
	if (normalizedBestOf) {
		setPayload.bestOfByRound = normalizedBestOf;
	}

	await collection.updateOne(
		filter,
		{
			$set: setPayload,
			$setOnInsert: {
				createdAt: now
			}
		},
		{ upsert: true }
	);

	const document = await collection.findOne(filter);
	return document ? withoutMongoId(document) : null;
}

export function buildMatchIdTeamMap(
	config: BracketConfigSummary | null
): Record<string, { teamAId: string | null; teamBId: string | null }> {
	if (!config || !Array.isArray(config.firstRound)) return {};
	const map: Record<string, { teamAId: string | null; teamBId: string | null }> = {};
	for (const entry of config.firstRound) {
		if (!entry?.matchId) continue;
		map[entry.matchId] = {
			teamAId: entry.teamAId ?? null,
			teamBId: entry.teamBId ?? null
		};
	}
	return map;
}
