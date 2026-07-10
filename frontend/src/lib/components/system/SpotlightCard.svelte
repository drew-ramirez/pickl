<script lang="ts">
  import type { Snippet } from 'svelte';

  export type SpotlightTone =
    | 'info'
    | 'success'
    | 'warning'
    | 'accent'
    | 'danger';

  const props = $props<{
    label: string;
    value: string;
    title: string;
    detail: string;
    tone?: SpotlightTone;
    media?: Snippet;
    class?: string;
  }>();

  const tone = $derived(props.tone ?? 'info');
  const media = $derived(props.media);
  const className = $derived(props.class ?? '');
</script>

<article class={`spotlight-card spotlight-card--${tone} ${className}`}>
  <div class="spotlight-card__copy">
    <p class="spotlight-card__label">{props.label}</p>
    <div>
      <p class="spotlight-card__value">{props.value}</p>
      <p class="spotlight-card__title">{props.title}</p>
      <p class="spotlight-card__detail">{props.detail}</p>
    </div>
  </div>

  {#if media}
    <div class="spotlight-card__media">{@render media()}</div>
  {/if}
</article>

<style>
  .spotlight-card {
    --spotlight-tone: var(--color-info);
    position: relative;
    min-height: 7.25rem;
    overflow: hidden;
    border: 1px solid
      color-mix(in srgb, var(--spotlight-tone) 28%, var(--border-default));
    border-radius: var(--radius-lg);
    background: linear-gradient(
      135deg,
      color-mix(in srgb, var(--spotlight-tone) 12%, transparent),
      color-mix(in srgb, var(--surface-card) 94%, transparent) 46%,
      color-mix(in srgb, var(--surface-panel) 86%, transparent)
    );
    padding: 0.75rem 1rem;
    box-shadow: var(--shadow-panel);
  }

  .spotlight-card--success {
    --spotlight-tone: var(--color-success);
  }

  .spotlight-card--warning {
    --spotlight-tone: var(--color-warning);
  }

  .spotlight-card--accent {
    --spotlight-tone: var(--color-accent);
  }

  .spotlight-card--danger {
    --spotlight-tone: var(--color-danger);
  }

  .spotlight-card__copy {
    position: relative;
    z-index: 1;
    display: flex;
    min-height: 5.75rem;
    max-width: calc(100% - 6rem);
    flex-direction: column;
    justify-content: space-between;
  }

  .spotlight-card__label {
    color: var(--color-accent-soft);
    font-size: 0.75rem;
    font-weight: 750;
    text-transform: uppercase;
  }

  .spotlight-card__value {
    color: var(--text-inverse);
    font-size: 1.875rem;
    font-weight: 650;
    letter-spacing: -0.025em;
    line-height: 1;
  }

  .spotlight-card__title,
  .spotlight-card__detail {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .spotlight-card__title {
    margin-top: 0.5rem;
    color: var(--text-default);
    font-size: 0.875rem;
    font-weight: 650;
  }

  .spotlight-card__detail {
    margin-top: 0.25rem;
    color: var(--text-muted);
    font-size: 0.75rem;
  }

  .spotlight-card__media {
    position: absolute;
    top: 50%;
    right: 1rem;
    width: 5rem;
    height: 5rem;
    transform: translateY(-50%);
    opacity: 0.9;
  }
</style>
