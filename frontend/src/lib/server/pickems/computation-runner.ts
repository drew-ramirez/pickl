import { listGames } from '$lib/server/mongo/games-repository';
import {
	getPickEmTemplate,
	upsertPickEmTemplate
} from '$lib/server/mongo/pickems-repository';
import { listTournamentUserPickems } from '$lib/server/mongo/users-repository';
import { createDefaultPickemTemplate } from '$lib/pickems/default-template';
import type { PickemComputationJob } from './computation-queue';
import { aggregateTournamentGames } from './aggregation';
import { computeQuestionOutcomes } from './outcomes';
import { scoreParticipants } from './scoring';
import type { CrystalBallQuestionTemplate, PickEmTemplateDocument } from '$lib/types/pickems';

export async function runPickemComputation(job: PickemComputationJob): Promise<void> {
	const { collectionId, tournamentId } = job;
	let template =
		(await getPickEmTemplate(collectionId, tournamentId)) ??
		createDefaultPickemTemplate(collectionId, tournamentId);

	try {
		const questionMap = buildQuestionMap(template);
		const games = await listGames(collectionId, { scope: 'tournament', tournamentId });

		if (!games.length) {
			console.warn(
				`[pickems] no games found for ${collectionId}/${tournamentId}; marking computation as complete`
			);
			template = await upsertPickEmTemplate({
				...template,
				computationStatus: 'processed',
				computationCompletedAt: new Date().toISOString(),
				computationError: 'No games available for this tournament.',
				updatedAt: new Date()
			});
			return;
		}

		const aggregates = aggregateTournamentGames(games);
		const outcomes = computeQuestionOutcomes(questionMap, aggregates);
		const participants = await listTournamentUserPickems(collectionId, tournamentId);
		const updatedUsers = await scoreParticipants(
			participants,
			collectionId,
			tournamentId,
			outcomes,
			questionMap
		);

		const completedAt = new Date().toISOString();
		await upsertPickEmTemplate({
			...template,
			computationStatus: 'processed',
			computationCompletedAt: completedAt,
			computationError: null,
			computedResults: {
				lastUpdatedAt: completedAt,
				questions: Object.fromEntries(
					Array.from(outcomes.entries()).map(([questionId, outcome]) => [
						questionId,
						{
							winners: outcome.rankings.slice(0, 1),
							rankings: outcome.rankings,
							optionId: outcome.optionId ?? null,
							value: outcome.value ?? null,
							detail: outcome.detail ?? null
						}
					])
				)
			},
			updatedAt: new Date()
		});

		console.info(
			`[pickems] computation finished for ${collectionId}/${tournamentId} (updated ${updatedUsers} participants)`
		);
	} catch (error) {
		await upsertPickEmTemplate({
			...template,
			computationStatus: 'open',
			computationError: error instanceof Error ? error.message : 'PickEms computation failed.',
			updatedAt: new Date()
		});
		throw error;
	}
}

function buildQuestionMap(template: PickEmTemplateDocument): Map<string, CrystalBallQuestionTemplate> {
	const map = new Map<string, CrystalBallQuestionTemplate>();
	const sections = template.crystalBall?.sections ?? [];
	for (const section of sections) {
		for (const question of section.questions ?? []) {
			map.set(question.questionId, question);
		}
	}
	return map;
}
