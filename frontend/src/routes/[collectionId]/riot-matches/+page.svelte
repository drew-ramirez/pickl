<script lang="ts">
  import RiotTournamentPanel from '../draft/_components/RiotTournamentPanel.svelte';
  let { data }: { data: { collectionId: string } } = $props();
</script>

<svelte:head><title>Tournament lobbies · PickL</title></svelte:head>
<div class="mx-auto w-full max-w-5xl space-y-4 p-4">
  <h1 class="text-2xl font-bold">Tournament lobbies</h1>
  <a class="ui-button" href={`/${encodeURIComponent(data.collectionId)}/draft`}
    >Draft a new game</a
  >
  <RiotTournamentPanel collectionId={data.collectionId} />
</div>
