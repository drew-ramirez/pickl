import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
	getUserCollectionPermission,
	isUserCollectionAdmin
} from '$lib/server/mongo/users-repository';
import { hasAdminToken } from '$lib/server/auth/admin-token';
import {
	getBracketResults,
	saveBracketResults,
	type BracketResultInput,
	type BracketResultSummary
} from '$lib/server/mongo/bracket-results-repository';
import { logAdminAction } from '$lib/server/admin-logger';

const ensureMongo = () => {
	if (!hasMongoConfiguration()) {
		throw error(503, 'MongoDB is not configured.');
	}
};

const normalizeStageId = (value?: string | null): string | null => {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return trimmed.length ? trimmed : null;
};

const extractStageId = (request: Request, fallback?: string | null): string | null => {
	const fromQuery = new URL(request.url).searchParams.get('stageId');
	return normalizeStageId(fromQuery ?? fallback ?? null);
};

const ensureCollectionAccess = (event: Parameters<RequestHandler>[0], collectionId: string) => {
	const session = event.locals.session;
	if (!session) return;

	const hasAccess =
		session.collections.includes(collectionId) ||
		Boolean(getUserCollectionPermission(session, collectionId));

	if (!hasAccess) {
		throw error(403, 'You do not have access to this collection.');
	}
};

const serializeSummary = (summary: BracketResultSummary | null) =>
	summary
		? {
				collectionId: summary.collectionId,
				tournamentId: summary.tournamentId,
				stageId: summary.stageId,
				updatedAt: summary.updatedAt?.toISOString?.() ?? null,
				matches: summary.matches ?? []
			}
		: { matches: [] };

const parseMatches = (input: unknown): BracketResultInput | null => {
	if (!Array.isArray(input)) return null;
	const normalized: BracketResultInput = [];
	for (const entry of input) {
		if (!entry || typeof entry !== 'object') return null;
		const candidate = entry as Record<string, unknown>;
		if (typeof candidate.matchId !== 'string' || !candidate.matchId.trim().length) return null;
		const a =
			typeof candidate.a === 'number'
				? candidate.a
				: typeof candidate.scoreA === 'number'
					? (candidate.scoreA as number)
					: 0;
		const b =
			typeof candidate.b === 'number'
				? candidate.b
				: typeof candidate.scoreB === 'number'
					? (candidate.scoreB as number)
					: 0;
		normalized.push({
			matchId: candidate.matchId.trim(),
			a,
			b
		});
	}
	return normalized;
};

export const GET: RequestHandler = async (event) => {
	ensureMongo();

	const collectionId = event.params.collectionId ?? 'default';
	const tournamentId = event.params.tournamentId;
	if (!tournamentId) {
		throw error(400, 'Tournament id is required.');
	}

	ensureCollectionAccess(event, collectionId);

	const stageId = extractStageId(event.request);
	const summary = await getBracketResults(collectionId, tournamentId, stageId);
	return json({ data: serializeSummary(summary) });
};

export const POST: RequestHandler = async (event) => {
	ensureMongo();

	const collectionId = event.params.collectionId ?? 'default';
	const tournamentId = event.params.tournamentId;
	if (!tournamentId) {
		throw error(400, 'Tournament id is required.');
	}

	const tokenAuthorized = hasAdminToken(event);
	if (!tokenAuthorized) {
		const session = event.locals.session;
		if (!session) {
			throw error(401, 'Authentication required.');
		}
		if (!isUserCollectionAdmin(session, collectionId)) {
			throw error(403, 'Collection admin permissions are required.');
		}
	}

	let body: unknown;
	try {
		body = await event.request.json();
	} catch {
		throw error(400, 'Request body must be valid JSON.');
	}

	if (!body || typeof body !== 'object') {
		throw error(400, 'Invalid payload.');
	}

	const payload = body as Record<string, unknown>;
	const matches = parseMatches(payload.matches);
	if (!matches) {
		throw error(400, 'Matches array is required.');
	}

	const stageId =
		extractStageId(event.request, normalizeStageId(payload.stageId as string | null)) ?? null;

	const summary = await saveBracketResults(collectionId, tournamentId, stageId, matches);
	void logAdminAction({
		action: 'update_bracket',
		actorId: tokenAuthorized ? 'token' : event.locals.session?.userId ?? 'unknown',
		actorName: tokenAuthorized ? 'admin-token' : event.locals.session?.username ?? null,
		collectionId,
		resourceType: 'bracket',
		resourceId: tournamentId,
		meta: {
			tournamentId,
			stageId,
			matchCount: matches.length,
			summary: `Updated bracket ${tournamentId}${stageId ? ` · stage:${stageId}` : ''} · matches:${matches.length}`
		}
	}).catch((err) => console.error('[admin-log] failed to log bracket update', err));
	return json({ data: serializeSummary(summary) });
};
