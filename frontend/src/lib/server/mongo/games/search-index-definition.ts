export const GAMES_ATLAS_SEARCH_INDEX_NAME = 'games_search';

export const GAMES_ATLAS_SEARCH_INDEX_DEFINITION = {
  mappings: {
    dynamic: false,
    fields: {
      collectionId: { type: 'token' },
      scope: { type: 'token' },
      tournamentId: { type: 'token' },
      tournamentStageId: { type: 'token' },
      slug: { type: 'string' },
      leagueName: { type: 'string' },
      tournamentName: { type: 'string' },
      notes: { type: 'string' },
      tags: { type: 'string' },
      meta: {
        type: 'document',
        fields: {
          date: { type: 'string' },
          game_id: { type: 'string' },
          scope: { type: 'string' },
        },
      },
      teams: {
        type: 'document',
        fields: {
          name: { type: 'string' },
          displayName: { type: 'string' },
          shortName: { type: 'string' },
          players: {
            type: 'document',
            fields: {
              summoner: { type: 'string' },
              champion: { type: 'string' },
              identity: {
                type: 'document',
                fields: {
                  puuid: { type: 'token' },
                  riotId: { type: 'string' },
                  gameName: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;
