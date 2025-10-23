import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
	listTournaments,
	upsertTournament,
	type UpsertTournamentPayload,
	type TournamentStageInput,
	type TournamentStageFormat
} from '$lib/server/mongo/tournaments-repository';
import { requireAdmin } from '$lib/server/api/admin-auth';

export const GET: RequestHandler = async ({ params }) => {
	if (!hasMongoConfiguration()) {
		return json({ data: [] });
	}

	const collectionId = params.collectionId ?? 'default';
	const tournaments = await listTournaments(collectionId);

	return json({ data: tournaments });
};

const sanitizePayload = (input: unknown): UpsertTournamentPayload | null => {
	if (!input || typeof input !== 'object') return null;
	const candidate = input as Record<string, unknown>;

	const name =
		typeof candidate.name === 'string' && candidate.name.trim().length
			? candidate.name.trim()
			: null;
	if (!name) return null;

	const tournamentId =
		typeof candidate.tournamentId === 'string' && candidate.tournamentId.trim().length
			? candidate.tournamentId.trim()
			: undefined;
	const description =
		typeof candidate.description === 'string' && candidate.description.trim().length
			? candidate.description.trim()
			: undefined;
	const slug =
		typeof candidate.slug === 'string' && candidate.slug.trim().length
			? candidate.slug.trim()
			: undefined;

	let stages: UpsertTournamentPayload['stages'];
	if (Array.isArray(candidate.stages)) {
		const allowedFormats: TournamentStageFormat[] = [
			'swiss',
			'single-elim',
			'double-elim',
			'round-robin',
			'custom',
			'pickup',
			'pickup-season'
		];

		const normalizedStages: TournamentStageInput[] = [];

		for (const rawStage of candidate.stages) {
			if (!rawStage || typeof rawStage !== 'object') return null;
			const stageCandidate = rawStage as Record<string, unknown>;
			const stageName =
				typeof stageCandidate.name === 'string' && stageCandidate.name.trim().length
					? stageCandidate.name.trim()
					: null;
			if (!stageName) return null;

			const stagePayload: TournamentStageInput = { name: stageName };

			if (typeof stageCandidate.stageId === 'string' && stageCandidate.stageId.trim().length) {
				stagePayload.stageId = stageCandidate.stageId.trim();
			}

			if (typeof stageCandidate.format === 'string') {
				const normalizedFormat = stageCandidate.format.trim().toLowerCase();
				if (allowedFormats.includes(normalizedFormat as TournamentStageFormat)) {
					stagePayload.format = normalizedFormat as TournamentStageFormat;
				}
			}

			if (typeof stageCandidate.order === 'number') {
				stagePayload.order = stageCandidate.order;
			}

			if (
				typeof stageCandidate.description === 'string' &&
				stageCandidate.description.trim().length
			) {
				stagePayload.description = stageCandidate.description.trim();
			}

			normalizedStages.push(stagePayload);
		}

		if (normalizedStages.length) {
			stages = normalizedStages;
		}
	}

	return {
		name,
		tournamentId,
		description,
		slug,
		stages
	};
};

export const POST: RequestHandler = async (event) => {
	requireAdmin(event);

	if (!hasMongoConfiguration()) {
		return json(
			{ error: 'MongoDB is not configured. Set MONGODB_URI before creating tournaments.' },
			{ status: 503 }
		);
	}

	let body: unknown;
	try {
		body = await event.request.json();
	} catch {
		return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
	}

	const payload = sanitizePayload(body);
	if (!payload) {
		return json(
			{
				error:
					'Invalid payload. Expected { name: string, tournamentId?: string, stages?: Array<{ name: string, stageId?: string }>' +
					', description?, slug? }'
			},
			{ status: 400 }
		);
	}

	const collectionId = event.params.collectionId ?? 'default';
	const result = await upsertTournament(collectionId, payload);

	return json({ data: result }, { status: 201 });
};
