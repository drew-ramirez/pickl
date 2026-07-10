<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import MatchCard from './MatchCard.svelte';

  const { Story } = defineMeta({
    title: 'Bracket/MatchCard',
    component: MatchCard,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  import { sampleMatch } from '$lib/testing/fixtures/esports';
</script>

<Story
  name="Best of three"
  args={{
    match: sampleMatch,
    compact: false,
    variant: 'default',
    editable: false,
  }}
/>
