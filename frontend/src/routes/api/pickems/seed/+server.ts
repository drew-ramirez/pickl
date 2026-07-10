import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/api/admin-auth';
import { upsertPickEmTemplate } from '$lib/server/mongo/pickems/repository';
import type {
  PickEmTemplateDocument,
  CrystalBallSectionTemplate,
  StagePickTemplate,
} from '$lib/types/pickems';

const DEFAULT_COLLECTION = 'default';

const playersSection: CrystalBallSectionTemplate = {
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
      allowCustomAnswer: true,
    },
    {
      questionId: 'player-most-different-champions',
      category: 'players',
      prompt: 'Which pro will play the most different champions?',
      points: 50,
      answerFormat: 'text',
      allowCustomAnswer: true,
    },
    {
      questionId: 'player-first-pentakill',
      category: 'players',
      prompt: 'Which pro will get at least one Pentakill?',
      points: 100,
      answerFormat: 'text',
      allowCustomAnswer: true,
    },
    {
      questionId: 'player-most-first-bloods',
      category: 'players',
      prompt: 'Which pro will get the most First Bloods?',
      points: 50,
      answerFormat: 'text',
      allowCustomAnswer: true,
    },
    {
      questionId: 'player-most-kills-single-game',
      category: 'players',
      prompt: 'Which pro will get the most kills in a single game?',
      points: 50,
      answerFormat: 'text',
      allowCustomAnswer: true,
    },
  ],
};

const teamsSection: CrystalBallSectionTemplate = {
  sectionId: 'teams',
  title: 'Teams',
  description: 'Team-wide achievements across the tournament.',
  questions: [
    {
      questionId: 'team-least-unique-champions',
      category: 'teams',
      prompt:
        'Which team will play the least unique champions (smallest champion pool)?',
      points: 50,
      answerFormat: 'text',
      allowCustomAnswer: true,
    },
    {
      questionId: 'team-longest-game',
      category: 'teams',
      prompt: 'Which team will be part of the longest game?',
      points: 50,
      answerFormat: 'text',
      allowCustomAnswer: true,
    },
    {
      questionId: 'team-shortest-game',
      category: 'teams',
      prompt: 'Which team will win the shortest game (duration)?',
      points: 50,
      answerFormat: 'text',
      allowCustomAnswer: true,
    },
    {
      questionId: 'team-most-kills',
      category: 'teams',
      prompt: 'Which team will get the most kills?',
      points: 50,
      answerFormat: 'text',
      allowCustomAnswer: true,
    },
  ],
};

const eventSection: CrystalBallSectionTemplate = {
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
      allowCustomAnswer: true,
    },
    {
      questionId: 'event-total-baron-steals',
      category: 'event',
      prompt: 'How many Baron steals will there be?',
      points: 50,
      answerFormat: 'numeric',
      allowCustomAnswer: true,
    },
    {
      questionId: 'event-reverse-sweeps',
      category: 'event',
      prompt:
        'How many reverse sweeps will there be in the Worlds Knockout Stage (out of 7 total Bo5s)?',
      points: 50,
      answerFormat: 'numeric',
      allowCustomAnswer: true,
    },
    {
      questionId: 'event-unique-champions',
      category: 'event',
      prompt: 'How many unique champions will be picked?',
      points: 50,
      answerFormat: 'numeric',
      allowCustomAnswer: true,
    },
    {
      questionId: 'event-teemo-picked',
      category: 'event',
      prompt: 'Will Teemo be picked?',
      points: 100,
      answerFormat: 'single-choice',
      options: [
        { optionId: 'yes', label: 'Yes' },
        { optionId: 'no', label: 'No' },
      ],
    },
  ],
};

const defaultStageTemplate = (
  teamOptions: { id: string; label: string }[],
): StagePickTemplate[] => [
  {
    stageId: 'swiss',
    name: 'Swiss Stage Advancement',
    description:
      'Predict which teams will advance through Swiss and how they finish.',
    format: 'swiss',
    pointsAvailable: 125,
    buckets: [
      {
        bucketId: 'three-zero',
        title: '3-0 - Undefeated',
        description: 'Teams that finish Swiss with a perfect 3-0 record.',
        maxEntries: 1,
        slots: [
          {
            slotId: 'three-zero-slot',
            label: 'Pick the 3-0 team',
            maxSelections: 1,
            metadata: { options: teamOptions },
          },
        ],
        metadata: { options: teamOptions },
      },
      {
        bucketId: 'three-one',
        title: '3-1 - Comfortable',
        description: 'Teams that advance with a 3-1 record.',
        maxEntries: 2,
        slots: [
          {
            slotId: 'three-one-slot-a',
            label: 'First 3-1 team',
            maxSelections: 1,
            metadata: { options: teamOptions },
          },
          {
            slotId: 'three-one-slot-b',
            label: 'Second 3-1 team',
            maxSelections: 1,
            metadata: { options: teamOptions },
          },
        ],
        metadata: { options: teamOptions },
      },
      {
        bucketId: 'three-two',
        title: '3-2 - Close Call',
        description: 'Teams that squeak by with a 3-2 record.',
        maxEntries: 2,
        slots: [
          {
            slotId: 'three-two-slot-a',
            label: 'First 3-2 team',
            maxSelections: 1,
            metadata: { options: teamOptions },
          },
          {
            slotId: 'three-two-slot-b',
            label: 'Second 3-2 team',
            maxSelections: 1,
            metadata: { options: teamOptions },
          },
        ],
        metadata: { options: teamOptions },
      },
    ],
    metadata: { options: teamOptions },
  },
];

export const POST: RequestHandler = async (event) => {
  requireAdmin(event);

  let body: unknown;
  try {
    body = await event.request.json();
  } catch (error) {
    console.warn('[pickems/seed] Failed to parse request body', error);
  }

  const payload = (body && typeof body === 'object' ? body : {}) as Record<
    string,
    unknown
  >;
  const collectionId =
    typeof payload.collectionId === 'string' &&
    payload.collectionId.trim().length
      ? payload.collectionId.trim()
      : DEFAULT_COLLECTION;
  const tournamentId =
    typeof payload.tournamentId === 'string' &&
    payload.tournamentId.trim().length
      ? payload.tournamentId.trim()
      : 'tiewhy-tcs-invitational';

  const teamOptions = Array.isArray(payload.teamOptions)
    ? (payload.teamOptions as { id: string; label: string }[]).filter(
        (option) =>
          typeof option.id === 'string' && typeof option.label === 'string',
      )
    : [
        { id: 'gen', label: 'GEN' },
        { id: 'g2', label: 'G2' },
        { id: 'blg', label: 'BLG' },
        { id: 'tes', label: 'TES' },
        { id: 't1', label: 'T1' },
        { id: 'hle', label: 'HLE' },
        { id: 'fly', label: 'FLY' },
        { id: 'al', label: 'AL' },
      ];

  const template: PickEmTemplateDocument = {
    collectionId,
    tournamentId,
    revision:
      typeof payload.revision === 'number' ? Math.max(1, payload.revision) : 1,
    crystalBall: {
      title: 'Crystal Ball',
      description:
        'Lock in your big-picture predictions before the event kicks off.',
      sections: [playersSection, teamsSection, eventSection],
    },
    stages: defaultStageTemplate(teamOptions),
    updatedAt: new Date(),
  };

  const result = await upsertPickEmTemplate(template);

  return json(
    {
      ok: true,
      template: result,
    },
    { status: 201 },
  );
};
