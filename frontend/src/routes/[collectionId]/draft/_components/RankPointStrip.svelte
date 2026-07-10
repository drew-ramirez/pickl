<script lang="ts">
  import type { RankBucket } from '$lib/utils/inhouse-draft';

  type RankOption = {
    value: RankBucket;
    label: string;
    shortLabel: string;
  };

  const props = $props<{
    options: RankOption[];
    rankPoints: Record<RankBucket, number>;
    canEdit: boolean;
    onRankPointChange: (rankBucket: RankBucket, points: number) => void;
  }>();

  const options = $derived(props.options);
  const rankPoints = $derived(props.rankPoints);
  const canEdit = $derived(props.canEdit);
  const onRankPointChange = $derived(props.onRankPointChange);
</script>

<div class="inhouse-rank-strip">
  <span>Rank Points</span>
  <div
    class="inhouse-rank-strip__grid"
    role="group"
    aria-label="Rank point presets"
  >
    {#each options as option}
      <label>
        <span class="rank-point-label" title={option.label} aria-hidden="true">
          {option.shortLabel}
        </span>
        <input
          type="number"
          min="0"
          max="99"
          step="1"
          value={rankPoints[option.value]}
          disabled={!canEdit}
          aria-label={`${option.label} points`}
          onchange={(event) =>
            onRankPointChange(
              option.value,
              Number((event.target as HTMLInputElement).value),
            )}
        />
      </label>
    {/each}
  </div>
</div>

<style>
  .inhouse-rank-strip {
    grid-column: 4 / 5;
    display: grid;
    align-items: stretch;
    gap: 0.25rem;
    min-width: 0;
  }

  .inhouse-rank-strip > span {
    color: var(--text-muted);
    font-size: 0.72rem;
    font-weight: 900;
    letter-spacing: 0;
    text-transform: uppercase;
  }

  .inhouse-rank-strip__grid {
    display: grid;
    grid-template-columns: var(--inhouse-rank-columns);
    gap: var(--inhouse-rank-gap);
    min-width: 0;
  }

  .inhouse-rank-strip label {
    display: grid;
    min-width: 0;
    gap: 0.2rem;
  }

  .rank-point-label {
    display: inline-flex;
    min-width: 1.55rem;
    height: 1.35rem;
    align-items: center;
    justify-content: center;
    justify-self: center;
    color: var(--text-muted);
    font-size: 0.72rem;
    font-weight: 950;
    line-height: 1;
  }

  .inhouse-rank-strip input {
    height: 1.95rem;
    min-width: 0;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 5px;
    background: #f4f7fb;
    padding: 0;
    color: #17202d;
    font: inherit;
    font-size: 0.95rem;
    font-weight: 900;
    line-height: 1;
    text-align: center;
    text-align-last: center;
    appearance: textfield;
    -moz-appearance: textfield;
  }

  .inhouse-rank-strip input::-webkit-inner-spin-button,
  .inhouse-rank-strip input::-webkit-outer-spin-button {
    margin: 0;
    -webkit-appearance: none;
  }

  .inhouse-rank-strip input:focus {
    border-color: color-mix(in srgb, var(--color-accent) 70%, transparent);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--color-accent) 24%, transparent),
      0 0 18px color-mix(in srgb, var(--color-accent) 12%, transparent);
    outline: none;
  }

  .inhouse-rank-strip input:disabled {
    cursor: not-allowed;
    opacity: 0.52;
  }

  @media (max-width: 720px) {
    .inhouse-rank-strip {
      grid-column: 4 / 5;
      width: auto;
      overflow-x: visible;
    }

    .inhouse-rank-strip__grid {
      min-width: 0;
    }

    .inhouse-rank-strip > span {
      text-align: center;
    }
  }
</style>
