<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import PlayerCard from './PlayerCard.svelte';

  const { Story } = defineMeta({
    title: 'Draft/PlayerCard',
    component: PlayerCard,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  import { samplePlayers } from '$lib/testing/fixtures/esports';
</script>

<Story name="Default" args={{ player: samplePlayers[0], readOnly: false }} />
