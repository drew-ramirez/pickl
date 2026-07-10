<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import PickemMatchCard from './PickemMatchCard.svelte';

  const { Story } = defineMeta({
    title: 'Pickems/PickemMatchCard',
    component: PickemMatchCard,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  import {
    samplePickemMatch,
    samplePickemParticipants,
  } from '$lib/testing/fixtures/esports';
</script>

<Story
  name="Selectable"
  args={{
    match: samplePickemMatch,
    participants: samplePickemParticipants,
    selectedTeamId: 't1',
    locked: false,
  }}
/>
