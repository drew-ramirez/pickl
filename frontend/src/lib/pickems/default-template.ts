import type { PickEmTemplateDocument, CrystalBallSectionTemplate } from '$lib/types/pickems';

const PLAYERS_SECTION: CrystalBallSectionTemplate = {
	sectionId: 'players',
	title: 'Players',
	description: 'Player-focused predictions for the entire event.',
	questions: [
		{
			questionId: 'player-highest-kda',
			category: 'players',
			prompt: 'Which pro will have the highest KDA?',
			points: 50,
			answerFormat: 'text',
			allowCustomAnswer: true
		},
		{
			questionId: 'player-most-different-champions',
			category: 'players',
			prompt: 'Which pro will play the most different champions?',
			points: 50,
			answerFormat: 'text',
			allowCustomAnswer: true
		},
		{
			questionId: 'player-first-pentakill',
			category: 'players',
			prompt: 'Which pro will get at least one pentakill?',
			points: 100,
			answerFormat: 'text',
			allowCustomAnswer: true
		},
		{
			questionId: 'player-most-first-bloods',
			category: 'players',
			prompt: 'Which pro will get the most First Bloods?',
			points: 50,
			answerFormat: 'text',
			allowCustomAnswer: true
		},
		{
			questionId: 'player-most-kills-single-game',
			category: 'players',
			prompt: 'Which pro will get the most kills in a single game?',
			points: 50,
			answerFormat: 'text',
			allowCustomAnswer: true
		}
	]
};

const TEAMS_SECTION: CrystalBallSectionTemplate = {
	sectionId: 'teams',
	title: 'Teams',
	description: 'Team-wide achievements across the tournament.',
	questions: [
		{
			questionId: 'team-smallest-champion-pool',
			category: 'teams',
			prompt: 'Which team will play the least unique champions (smallest champion pool)?',
			points: 50,
			answerFormat: 'text',
			allowCustomAnswer: true
		},
		{
			questionId: 'team-longest-game',
			category: 'teams',
			prompt: 'Which team will be part of the longest game?',
			points: 50,
			answerFormat: 'text',
			allowCustomAnswer: true
		},
		{
			questionId: 'team-shortest-game',
			category: 'teams',
			prompt: 'Which team will win the shortest game (duration)?',
			points: 50,
			answerFormat: 'text',
			allowCustomAnswer: true
		},
		{
			questionId: 'team-most-kills',
			category: 'teams',
			prompt: 'Which team will get the most kills?',
			points: 50,
			answerFormat: 'text',
			allowCustomAnswer: true
		},
		{
			questionId: 'team-most-objective-control',
			category: 'teams',
			prompt: 'Which team will have the most objective control (dragon + baron takedowns)?',
			points: 50,
			answerFormat: 'text',
			allowCustomAnswer: true
		}
	]
};

const EVENT_SECTION: CrystalBallSectionTemplate = {
	sectionId: 'event',
	title: 'Event',
	description: 'Macro predictions about the event as a whole.',
	questions: [
		{
			questionId: 'event-total-pentakills',
			category: 'event',
			prompt: 'How many Pentakills will there be?',
			points: 50,
			answerFormat: 'numeric',
			allowCustomAnswer: true
		},
		{
			questionId: 'event-total-baron-steals',
			category: 'event',
			prompt: 'How many Baron steals will there be?',
			points: 50,
			answerFormat: 'numeric',
			allowCustomAnswer: true
		},
		{
			questionId: 'event-total-reverse-sweeps',
			category: 'event',
			prompt:
				'How many reverse sweeps will there be in the Worlds Knockout Stage (out of 7 total Bo5s)?',
			points: 50,
			answerFormat: 'numeric',
			allowCustomAnswer: true
		},
		{
			questionId: 'event-unique-champions-picked',
			category: 'event',
			prompt: 'How many unique champions will be picked?',
			points: 50,
			answerFormat: 'numeric',
			allowCustomAnswer: true
		},
		{
			questionId: 'event-teemo-picked',
			category: 'event',
			prompt: 'Will Teemo be picked?',
			points: 100,
			answerFormat: 'single-choice',
			options: [
				{ optionId: 'yes', label: 'Yes' },
				{ optionId: 'no', label: 'No' }
			]
		}
	]
};

const BASE_TEMPLATE = {
	crystalBall: {
		title: 'Crystal Ball',
		description: 'Lock in your big-picture predictions before the event kicks off.',
		sections: [PLAYERS_SECTION, TEAMS_SECTION, EVENT_SECTION]
	}
};

export function createDefaultPickemTemplate(
	collectionId: string,
	tournamentId: string
): PickEmTemplateDocument {
	const now = new Date();
	return {
		collectionId,
		tournamentId,
		revision: 1,
		crystalBall: JSON.parse(JSON.stringify(BASE_TEMPLATE.crystalBall)),
		stages: [],
		createdAt: now,
		updatedAt: now
	};
}
