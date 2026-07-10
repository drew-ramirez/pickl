<script lang="ts">
  import type { PlayerRow } from '../../../types';

  const props = $props<{
    players: PlayerRow[];
    firstBloodId: string | null;
    onSetFirstBlood: (id: string | null) => void;
  }>();

  const players = $derived(props.players ?? []);
  const firstBloodId = $derived(props.firstBloodId ?? '');
  const onSetFirstBlood = $derived(props.onSetFirstBlood);
</script>

<div>
  <label
    for="first-blood-player"
    class="text-[10px] font-semibold text-[var(--text-subtle)]"
  >
    First Blood
  </label>
  <select
    id="first-blood-player"
    class="ui-select w-[240px]"
    value={firstBloodId}
    onchange={(event) =>
      onSetFirstBlood((event.currentTarget as HTMLSelectElement).value || null)}
  >
    <option value="">None</option>
    {#each players as player (player.id)}
      <option value={player.id}>
        {player.team === 'blue' ? 'Blue' : 'Red'}
        {player.slot.toString().padStart(2, '0')} &#8212; {player.champion ||
          'Champ'} / {player.summoner || 'Summoner'}
      </option>
    {/each}
  </select>
</div>
