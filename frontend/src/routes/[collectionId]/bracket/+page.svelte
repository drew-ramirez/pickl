<script lang="ts">
  import BracketPage from './_components/BracketPage.svelte';

  type IncomingTournament = {
    tournamentId: string;
    name: string;
    updatedAt?: Date | string | null;
    stages: Array<{ stageId: string; name: string }>;
    teams?: Array<{
      name?: string | null;
      players?: Array<{ profileIconId?: number | null }>;
    }>;
  };

  const { data } = $props<{
    data: {
      collection: { collectionId: string; name: string };
      tournaments: IncomingTournament[];
      viewer?: { isCollectionAdmin?: boolean } | null;
    };
  }>();

  const bracketData = {
    collection: data.collection,
    tournaments: data.tournaments.map((t: IncomingTournament) => ({
      ...t,
      updatedAt:
        t.updatedAt instanceof Date
          ? t.updatedAt.toISOString()
          : typeof t.updatedAt === 'string'
            ? t.updatedAt
            : null,
    })),
    viewer: data.viewer
      ? { isCollectionAdmin: data.viewer.isCollectionAdmin ?? false }
      : undefined,
  };
</script>

<BracketPage data={bracketData} />
