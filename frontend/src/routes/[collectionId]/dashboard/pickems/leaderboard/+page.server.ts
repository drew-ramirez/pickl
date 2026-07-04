import type { PageServerLoad } from './$types';
import { listPickemStandings } from '$lib/server/mongo/pickems-repository';
import type { PickemStanding } from '$lib/server/mongo/users-repository';
import { logCache, redisAvailable, redisGet, redisKey, redisSet } from '$lib/server/redis';
import { loadPickemsStatus } from '$lib/server/pickems/status/aggregator';
import { scoreQuestionByLeaders } from '$lib/utils/pickems-live-scoring';

const STANDINGS_TTL_SECONDS = 10 * 60;
const LEADERBOARD_PAGE_SIZE = 10;

export const load: PageServerLoad = async ({ parent, url }) => {
	const parentData = await parent();
	const collectionId = parentData.collectionId ?? parentData.collection?.collectionId ?? 'default';
	const selectedTournamentId = parentData.selectedTournamentId ?? null;
	const pageParam = url.searchParams.get('page');
	const page = Math.max(1, Number(pageParam || '1'));

	let fullStandings: PickemStanding[] = [];
	let status: Awaited<ReturnType<typeof loadPickemsStatus>> | null = null;
	const statusCacheKey = redisKey(
		'pickems',
		'status',
		collectionId,
		selectedTournamentId ?? 'none'
	);

	if (selectedTournamentId) {
		const cacheKey = redisKey(
			'pickems',
			'standings',
			collectionId,
			selectedTournamentId,
			'with-answers'
		);

		if (redisAvailable) {
			fullStandings = (await redisGet<PickemStanding[]>(cacheKey)) ?? [];
			if (fullStandings.length) logCache('hit', cacheKey);
			else logCache('miss', cacheKey);
		}

		if (!fullStandings.length) {
			fullStandings = await listPickemStandings(collectionId, selectedTournamentId, {
				includeAnswers: true
			});

			if (redisAvailable && fullStandings.length) {
				void redisSet(cacheKey, fullStandings, { ttlSeconds: STANDINGS_TTL_SECONDS }).catch(
					(err) => {
						console.warn('[pickems] Failed to cache standings', err);
					}
				);
				logCache('set', cacheKey, { ttlSeconds: STANDINGS_TTL_SECONDS });
			}
		}

		// pull pickems status for live scoring (cached)
		if (redisAvailable) {
			status = (await redisGet<typeof status>(statusCacheKey)) ?? null;
			if (status) logCache('hit', statusCacheKey);
			else logCache('miss', statusCacheKey);
		}
		if (!status) {
			status = await loadPickemsStatus(collectionId, parentData.scope ?? undefined, {
				tournament: parentData.selectedTournament ?? null
			});
			if (redisAvailable && status) {
				void redisSet(statusCacheKey, status, { ttlSeconds: STANDINGS_TTL_SECONDS }).catch((err) =>
					console.warn('[pickems] Failed to cache pickems status for standings', err)
				);
				logCache('set', statusCacheKey, { ttlSeconds: STANDINGS_TTL_SECONDS });
			}
		}

		// compute live crystal points from template + status
		if (status && parentData.template?.crystalBall) {
			const templateQuestions = parentData.template.crystalBall.sections
				.flatMap((section) => section.questions)
				.filter(Boolean);

			fullStandings = fullStandings.map((entry) => {
				const answers = entry.crystalBallAnswers ?? [];
				const liveCrystalPoints = answers.reduce((sum, answer) => {
					const question = templateQuestions.find((q) => q.questionId === answer.questionId);
					if (!question || !answer.answerIds || !answer.answerIds.length) return sum;
					const firstAnswer = answer.answerIds[0];
					const result = scoreQuestionByLeaders(
						question.questionId,
						question.category,
						firstAnswer,
						question.points,
						status as any
					);
					return sum + result.score;
				}, 0);

				const liveTotalPoints = entry.stagePoints + liveCrystalPoints;
				return {
					...entry,
					liveCrystalPoints,
					liveTotalPoints
				};
			});
		}
	}

	if (selectedTournamentId) {
		fullStandings = fullStandings.sort((a, b) => {
			const aScore = a.liveTotalPoints ?? a.totalPoints ?? 0;
			const bScore = b.liveTotalPoints ?? b.totalPoints ?? 0;
			return bScore - aScore;
		});
	}

	const total = fullStandings.length;
	const totalPages = Math.max(1, Math.ceil(total / LEADERBOARD_PAGE_SIZE));
	const effectivePage = Math.min(page, totalPages);
	const start = (effectivePage - 1) * LEADERBOARD_PAGE_SIZE;
	const paginated = fullStandings.slice(start, start + LEADERBOARD_PAGE_SIZE);

	return {
		...parentData,
		standings: paginated,
		page: effectivePage,
		total,
		totalPages,
		pageSize: LEADERBOARD_PAGE_SIZE
	};
};
