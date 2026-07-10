<script lang="ts">
  export let title: string;
  export let subtitle: string | undefined = undefined;
  export let teams: string[] = [];
  export let accent: 'advances' | 'eliminated';
  export let ariaLabel: string | undefined = undefined;

  const accentTokens = {
    advances: {
      heading: 'text-[var(--color-success)]',
      chip: 'bg-[rgba(0,255,89,0.1)] text-[var(--color-success)] border border-[rgba(0,255,89,0.34)]',
      empty: 'text-white/45',
    },
    eliminated: {
      heading: 'text-[var(--color-danger)]',
      chip: 'bg-[rgba(255,0,72,0.1)] text-[var(--color-danger)] border border-[rgba(255,0,72,0.34)]',
      empty: 'text-white/45',
    },
  };

  const tokens = accentTokens[accent];

  const initialFor = (name: string) => {
    const trimmed = name?.trim();
    if (!trimmed) return '?';
    const letter = trimmed.replace(/[^A-Za-z0-9]/g, '').charAt(0);
    return letter ? letter.toUpperCase() : trimmed.charAt(0).toUpperCase();
  };

  $: label = ariaLabel ?? (subtitle ? `${title} ${subtitle}` : title);
</script>

<section
  class="surface-card flex w-full flex-col gap-2.5 px-2.5 py-2.5"
  aria-label={label}
>
  <header class="space-y-0.5">
    <h3 class={`text-[11px] font-semibold ${tokens.heading}`}>
      {title}
    </h3>
    {#if subtitle}
      <p class="text-[11px] text-white/50">{subtitle}</p>
    {/if}
  </header>

  <ul class="flex flex-col gap-1.5" role="list">
    {#if teams.length}
      {#each teams as team, i (team + i)}
        <li
          class={`flex h-7 items-center gap-2 rounded-md px-2.5 text-xs font-medium transition ${tokens.chip}`}
          role="listitem"
        >
          <span
            class="flex h-4 w-4 items-center justify-center rounded-[4px] bg-black text-[10px] font-semibold text-white/65"
          >
            {initialFor(team)}
          </span>
          <span class="truncate">{team}</span>
        </li>
      {/each}
    {:else}
      <li
        class={`h-7 rounded-md px-2.5 text-xs leading-7 ${tokens.empty}`}
        role="listitem"
      >
        Pending results
      </li>
    {/if}
  </ul>
</section>
