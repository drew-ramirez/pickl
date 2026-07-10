<script lang="ts">
  import Info from '@lucide/svelte/icons/info';

  const id = $props.id();
  const columns = [
    {
      label: 'Person',
      help: null,
      align: 'left',
    },
    {
      label: 'Riot Link',
      help: 'Add a Riot ID when this name should match uploads and draft tools.',
      align: 'left',
    },
    {
      label: 'Access',
      help: 'Add a Discord username only when this person needs Manager+ collection permissions. They get the role after logging in with Discord.',
      align: 'left',
    },
    {
      label: 'Peak Rank',
      help: 'Use this to override/autoset their skill level for draft boards and inhouse balance.',
      align: 'right',
    },
    {
      label: 'Roles',
      help: 'Pick the roles they usually play. Multiple roles can be active.',
      align: 'right',
    },
  ] as const;
</script>

<div class="member-grid member-grid--head">
  {#each columns as column, index}
    <span>
      {column.label}
      {#if column.help}
        <span
          class:help-tooltip--right={column.align === 'right'}
          class="help-tooltip"
        >
          <button
            type="button"
            class="help-icon"
            aria-label={`${column.label} help`}
            aria-describedby={`${id}-help-${index}`}
          >
            <Info size={15} strokeWidth={2.3} aria-hidden="true" />
          </button>
          <span
            id={`${id}-help-${index}`}
            class="help-tooltip__bubble"
            role="tooltip"
          >
            {column.help}
          </span>
        </span>
      {/if}
    </span>
  {/each}
</div>

<style>
  .member-grid {
    display: grid;
    grid-template-columns:
      minmax(205px, 0.75fr) minmax(310px, 0.95fr) minmax(360px, 1.08fr)
      minmax(165px, 0.5fr) minmax(210px, 0.62fr);
    gap: 0.75rem;
    align-items: center;
  }

  .member-grid--head {
    border-bottom: 1px solid var(--border-default);
    padding: 0.85rem 1rem;
    color: var(--text-subtle);
    font-size: 0.72rem;
    font-weight: 950;
    text-transform: uppercase;
  }

  .member-grid--head span {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }

  .help-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.15rem;
    height: 1.15rem;
    border: 1px solid var(--border-default);
    border-radius: 999px;
    background: color-mix(in srgb, var(--surface-panel) 82%, transparent);
    color: var(--color-accent-soft);
    cursor: help;
    padding: 0;
  }

  .help-icon:focus-visible {
    box-shadow: 0 0 0 2px
      color-mix(in srgb, var(--color-accent) 45%, transparent);
    outline: none;
  }

  .help-tooltip {
    position: relative;
    display: inline-flex;
    align-items: center;
  }

  .help-tooltip__bubble {
    position: absolute;
    z-index: 30;
    top: calc(100% + 0.45rem);
    left: 0;
    width: 13.75rem;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--surface-panel-muted) 96%, black);
    box-shadow: var(--shadow-modal);
    color: var(--text-muted);
    font-size: 0.76rem;
    font-weight: 760;
    line-height: 1.35;
    opacity: 0;
    padding: 0.65rem 0.7rem;
    pointer-events: none;
    text-transform: none;
    transition: opacity 80ms ease;
    visibility: hidden;
    white-space: normal;
  }

  .help-tooltip--right .help-tooltip__bubble {
    right: 0;
    left: auto;
  }

  .help-tooltip:hover .help-tooltip__bubble,
  .help-tooltip:focus-within .help-tooltip__bubble {
    opacity: 1;
    visibility: visible;
  }

  @media (max-width: 1380px) {
    .member-grid {
      min-width: 1260px;
    }
  }

  @media (max-width: 760px) {
    .member-grid--head {
      display: none;
    }
  }
</style>
