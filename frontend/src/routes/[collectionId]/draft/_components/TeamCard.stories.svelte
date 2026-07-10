<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import TeamCard from './TeamCard.svelte';

  const { Story } = defineMeta({
    title: 'Draft/TeamCard',
    component: TeamCard,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  import { sampleDraftTeam } from '$lib/testing/fixtures/esports';

  const noop = () => {};
</script>

<Story name="Filled">
  {#snippet template()}
    <div class="w-80">
      <TeamCard team={sampleDraftTeam} readOnly assign={noop} compact={false} />
    </div>
  {/snippet}
</Story>
