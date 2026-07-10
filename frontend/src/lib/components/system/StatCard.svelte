<script lang="ts">
  type DeltaKind = 'up' | 'down' | 'neutral';
  type Tone = 'neutral' | 'purple' | 'blue' | 'green' | 'red' | 'gold';

  const props = $props<{
    label: string;
    value: string | number;
    deltaText?: string | null;
    deltaKind?: DeltaKind | null;
    tone?: Tone;
    description?: string | null;
    iconUrl?: string | null;
    class?: string;
  }>();

  const label = $derived(props.label);
  const value = $derived(props.value);
  const deltaText = $derived(props.deltaText ?? '');
  const description = $derived(props.description ?? '');
  const iconUrl = $derived(props.iconUrl ?? null);
  const tone = $derived(props.tone ?? 'neutral');
  const className = $derived(props.class ?? '');
  const resolvedDeltaKind = $derived<DeltaKind>(
    props.deltaKind ??
      (!deltaText
        ? 'neutral'
        : deltaText.trim().startsWith('-')
          ? 'down'
          : deltaText.trim().startsWith('+')
            ? 'up'
            : 'neutral'),
  );

  const deltaClass = $derived(
    resolvedDeltaKind === 'up'
      ? 'text-[var(--status-success-text)]'
      : resolvedDeltaKind === 'down'
        ? 'text-[var(--status-danger-text)]'
        : 'text-white/60',
  );

  const toneColor = $derived(
    tone === 'purple'
      ? 'var(--color-accent)'
      : tone === 'blue'
        ? 'var(--color-info)'
        : tone === 'green'
          ? 'var(--color-success)'
          : tone === 'red'
            ? 'var(--color-danger)'
            : tone === 'gold'
              ? 'var(--color-warning)'
              : 'rgba(205,211,248,0.72)',
  );
</script>

<section
  class={`relative flex min-h-[5rem] flex-col justify-center gap-2 rounded-[8px] border border-[rgba(185,185,185,0.16)] bg-[var(--surface-card)] px-5 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.035)] ${className}`}
  style={`--stat-tone:${toneColor}`}
>
  <div
    class="pointer-events-none absolute inset-0 rounded-[inherit] opacity-80"
    style="background: linear-gradient(135deg, color-mix(in srgb, var(--stat-tone) 12%, transparent), rgba(255,255,255,0.035) 28%, transparent 70%);"
    aria-hidden="true"
  ></div>

  <div class="flex items-start justify-between gap-3">
    <p class="relative text-[12px] leading-[15px] font-light text-white/70">
      {label}
    </p>
    {#if iconUrl}
      <img
        src={iconUrl}
        alt=""
        class="relative h-7 w-7 rounded-md border border-white/10 object-cover"
        loading="lazy"
        decoding="async"
      />
    {/if}
  </div>

  <div class="relative flex flex-wrap items-end gap-2">
    <p class="text-[24px] leading-none font-semibold text-white">{value}</p>
    {#if deltaText}
      <span
        class={`inline-flex items-center gap-1 text-[12px] leading-[15px] font-semibold ${deltaClass}`}
      >
        {#if resolvedDeltaKind === 'up'}
          <svg
            width="9"
            height="9"
            viewBox="0 0 9 9"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2 5.5L4.5 3L7 5.5"
              stroke="currentColor"
              stroke-width="1.1"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        {:else if resolvedDeltaKind === 'down'}
          <svg
            width="9"
            height="9"
            viewBox="0 0 9 9"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2 3.5L4.5 6L7 3.5"
              stroke="currentColor"
              stroke-width="1.1"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        {:else}
          <svg
            width="9"
            height="9"
            viewBox="0 0 9 9"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2 4.5H7"
              stroke="currentColor"
              stroke-width="1.1"
              stroke-linecap="round"
            />
          </svg>
        {/if}
        {deltaText}
      </span>
    {/if}
  </div>

  {#if description}
    <p class="relative text-xs leading-5 text-white/45">{description}</p>
  {/if}
</section>
