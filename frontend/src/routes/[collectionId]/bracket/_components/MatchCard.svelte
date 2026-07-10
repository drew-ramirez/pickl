<script lang="ts">
  import { browser } from '$app/environment';
  import type { Match } from '$lib/types/bracket';
  import { resolved, updateResult } from '$lib/stores/bracket';
  import {
    removeMatchRect,
    setHoveredMatch,
    updateMatchRect,
  } from '$lib/stores/connectors';
  import { onMount, onDestroy } from 'svelte';

  const p = $props<{
    match: Match;
    compact?: boolean;
    variant?: 'default' | 'swiss';
    showFooter?: boolean;
    editable?: boolean;
  }>();

  const match = $derived(p.match);
  const compact = $derived(p.compact ?? false);
  const variant = $derived(p.variant ?? 'default');
  const showFooter = $derived(p.showFooter);
  const editable = $derived(p.editable ?? true);

  const isSwiss = $derived(variant === 'swiss');
  const footerVisible = $derived(showFooter ?? variant !== 'swiss');

  let a = $state(0);
  let b = $state(0);
  let cardEl = $state<HTMLDivElement | null>(null);
  let resizeObserver = $state<ResizeObserver | null>(null);
  let scheduled = $state(0);

  let lastMatchId = $state<string | null>(null);

  const infoA = $derived($resolved.slotInfo(match.a));
  const infoB = $derived($resolved.slotInfo(match.b));
  const nameA = $derived(infoA.name);
  const nameB = $derived(infoB.name);
  const matchLabel = $derived(`${nameA} vs ${nameB}`);

  const winTarget = $derived(Math.floor(match.bo / 2) + 1);
  const maxScore = $derived(a > b ? a : b);
  const isSeriesComplete = $derived(maxScore >= winTarget);
  const teamALoses = $derived(isSeriesComplete && a < b);
  const teamBLoses = $derived(isSeriesComplete && b < a);

  const teamInitial = (slot: Match['a']) => {
    const name = $resolved.nameOf(slot);
    const trimmed = name?.trim();
    if (!trimmed) return '?';
    const cleaned = trimmed.replace(/[^A-Za-z0-9]/g, '');
    const initial = cleaned.charAt(0) || trimmed.charAt(0);
    return initial.toUpperCase();
  };

  const cardClass = $derived(
    isSwiss
      ? 'group surface-card relative flex flex-col px-3 py-2 transition focus-within:border-[var(--color-accent)]'
      : compact
        ? 'surface-card min-h-[56px] p-2 transition focus-within:border-[var(--color-accent)] hover:border-[rgba(156,106,255,0.45)]'
        : 'surface-card min-h-[64px] p-2 transition focus-within:border-[var(--color-accent)] hover:border-[rgba(156,106,255,0.45)]',
  );

  const inputClass = $derived(
    isSwiss
      ? 'h-[26px] w-9 rounded-md border border-[rgba(185,185,185,0.2)] bg-black text-center text-[12px] font-bold text-white tabular-nums focus:border-[var(--color-accent)] focus:outline-none'
      : compact
        ? 'w-8 rounded border border-[rgba(185,185,185,0.2)] bg-black px-1 py-0.5 text-[11px] font-bold text-white tabular-nums'
        : 'w-10 rounded border border-[rgba(185,185,185,0.2)] bg-black px-1 py-0.5 text-xs font-bold text-white tabular-nums',
  );

  const stepperInputClass = $derived(
    isSwiss
      ? inputClass
      : `${inputClass} pr-5 appearance-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`,
  );

  const controlsClass = $derived(
    compact
      ? 'pointer-events-auto absolute inset-y-0 right-0 flex h-full w-4 flex-col overflow-hidden rounded-[3px] bg-[var(--surface-accent-muted)] opacity-0 transition group-hover:opacity-100'
      : 'pointer-events-auto absolute inset-y-0 right-0 flex h-full w-4 flex-col overflow-hidden rounded-[3px] bg-[var(--surface-accent-muted)] opacity-0 transition group-hover:opacity-100',
  );

  const controlButtonBase =
    'flex-1 flex items-center justify-center text-[var(--text-muted)] leading-none transition focus:outline-none';
  const controlButtonUpperClass = $derived(
    `${controlButtonBase} bg-[var(--surface-accent-muted)] text-[5px] hover:text-white`,
  );
  const controlButtonLowerClass = $derived(
    `${controlButtonBase} border-t border-[rgba(156,106,255,0.25)] bg-[var(--surface-accent-muted)] text-[5px] hover:text-white`,
  );

  const nameClass = $derived(
    isSwiss
      ? 'truncate text-[12px] font-semibold text-[var(--text-default)]'
      : compact
        ? 'truncate text-[13px]'
        : 'truncate text-sm',
  );

  const rowClass = $derived(
    isSwiss
      ? 'grid h-[28px] grid-cols-[1fr_auto] items-center gap-2'
      : 'mt-1 flex items-center justify-between',
  );

  const baseDotClass = $derived(
    isSwiss
      ? 'hidden'
      : compact
        ? 'h-1.5 w-1.5 rounded-full'
        : 'h-2.5 w-2.5 rounded-full',
  );

  const dotColorClass = (info: { status: string }, isLoser = false) => {
    if (isSwiss) return baseDotClass;
    if (isLoser) return `${baseDotClass} bg-[var(--color-danger)]`;
    if (info.status === 'tbd') return `${baseDotClass} bg-[var(--text-subtle)]`;
    if (info.status === 'bye') return `${baseDotClass} bg-[var(--text-muted)]`;
    if (info.status === 'winner' || info.status === 'seed')
      return `${baseDotClass} bg-[var(--color-success)]`;
    if (info.status === 'loser')
      return `${baseDotClass} bg-[var(--color-danger)]`;
    return `${baseDotClass} bg-[var(--color-info)]`;
  };

  function commit() {
    if (!editable) return;
    updateResult(match.id, a, b);
  }

  const measure = () => {
    if (!cardEl) return;
    updateMatchRect(match.id, cardEl.getBoundingClientRect());
  };

  const scheduleMeasure = () => {
    if (!browser || scheduled) return;
    scheduled = requestAnimationFrame(() => {
      scheduled = 0;
      measure();
    });
  };

  function handleResize() {
    scheduleMeasure();
  }

  onMount(() => {
    if (!browser) return;
    scheduleMeasure();
    resizeObserver = new ResizeObserver(() => scheduleMeasure());
    if (cardEl && resizeObserver) resizeObserver.observe(cardEl);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleResize, true);
  });

  onDestroy(() => {
    if (!browser) {
      removeMatchRect(match.id);
      return;
    }
    if (scheduled) {
      cancelAnimationFrame(scheduled);
      scheduled = 0;
    }
    if (resizeObserver && cardEl) resizeObserver.unobserve(cardEl);
    resizeObserver = null;
    removeMatchRect(match.id);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('scroll', handleResize, true);
  });

  function handleMouseEnter() {
    setHoveredMatch(match.id);
  }

  function handleMouseLeave() {
    setHoveredMatch(null);
  }

  function normalizeScore(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.floor(value));
  }

  function setScore(side: 'a' | 'b', rawValue: number, shouldCommit = false) {
    if (!editable) return;
    const otherScore = side === 'a' ? b : a;
    const normalizedOther = normalizeScore(otherScore);
    const maxTotal = match.bo;
    const maxForSide = Math.max(0, maxTotal - normalizedOther);
    const next = Math.min(normalizeScore(rawValue), maxForSide);

    if (side === 'a') {
      a = next;
    } else {
      b = next;
    }

    if (shouldCommit) commit();
  }

  function adjustScore(side: 'a' | 'b', delta: number) {
    if (!editable) return;
    const current = side === 'a' ? a : b;
    setScore(side, current + delta, true);
  }

  function handleInput(side: 'a' | 'b', event: Event) {
    if (!editable) return;
    const target = event.target as HTMLInputElement;
    const next = Number(target.value);
    setScore(side, Number.isNaN(next) ? 0 : next, false);
  }

  $effect(() => {
    scheduleMeasure();
  });

  $effect(() => {
    const id = match.id;

    if (lastMatchId && lastMatchId !== id) {
      removeMatchRect(lastMatchId);
      setHoveredMatch(null);
    }

    a = match.result?.a ?? 0;
    b = match.result?.b ?? 0;

    lastMatchId = id;

    scheduleMeasure();
  });
</script>

<div
  bind:this={cardEl}
  class={cardClass}
  onmouseenter={handleMouseEnter}
  onmouseleave={handleMouseLeave}
  role={isSwiss ? 'listitem' : 'group'}
  aria-label={matchLabel}
>
  {#if isSwiss}
    <div class="flex flex-col gap-1">
      <div class={rowClass}>
        <div class="flex min-w-0 items-center gap-2 overflow-hidden">
          <span
            class="flex h-4 w-4 items-center justify-center rounded-[4px] bg-black text-[9px] font-semibold text-[var(--color-accent-soft)] lg:h-5 lg:w-5 lg:text-[11px]"
          >
            {teamInitial(match.a)}
          </span>
          <span class={nameClass}>{$resolved.nameOf(match.a)}</span>
        </div>
        <input
          type="number"
          min="0"
          class={inputClass}
          bind:value={a}
          onchange={commit}
          disabled={!editable}
          readonly={!editable}
        />
      </div>

      <div class="h-px w-full bg-[var(--border-default)]"></div>

      <div class={rowClass}>
        <div class="flex min-w-0 items-center gap-2 overflow-hidden">
          <span
            class="flex h-4 w-4 items-center justify-center rounded-[4px] bg-black text-[9px] font-semibold text-[var(--color-accent-soft)] lg:h-5 lg:w-5 lg:text-[11px]"
          >
            {teamInitial(match.b)}
          </span>
          <span class={nameClass}>{$resolved.nameOf(match.b)}</span>
        </div>
        <input
          type="number"
          min="0"
          class={inputClass}
          bind:value={b}
          onchange={commit}
          disabled={!editable}
          readonly={!editable}
        />
      </div>
    </div>
  {:else}
    <div
      class={`flex items-center justify-between ${editable ? '' : 'opacity-90'}`}
    >
      <div class="flex min-w-0 items-center gap-2">
        <span class={dotColorClass(infoA, teamALoses)}></span>
        <span
          class={`${nameClass} ${teamALoses ? 'text-[var(--color-danger)]' : 'text-white'}`}
          >{nameA}</span
        >
      </div>
      <div class="group relative inline-flex items-stretch">
        <input
          type="number"
          min="0"
          class={stepperInputClass}
          value={a}
          oninput={(e) => handleInput('a', e)}
          onchange={commit}
          inputmode="numeric"
          disabled={!editable}
          readonly={!editable}
        />
        {#if editable}
          <div class={controlsClass} aria-hidden="false" role="group">
            <button
              type="button"
              class={controlButtonUpperClass}
              onclick={() => adjustScore('a', 1)}
              aria-label="Increase score"
            >
              <svg
                width="8"
                height="4"
                viewBox="0 0 10 6"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M1 5L5 1L9 5"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              class={controlButtonLowerClass}
              onclick={() => adjustScore('a', -1)}
              aria-label="Decrease score"
            >
              <svg
                width="8"
                height="4"
                viewBox="0 0 10 6"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M1 1L5 5L9 1"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
          </div>
        {/if}
      </div>
    </div>

    <div class={rowClass}>
      <div class="flex min-w-0 items-center gap-2">
        <span class={dotColorClass(infoB, teamBLoses)}></span>
        <span
          class={`${nameClass} ${teamBLoses ? 'text-[var(--color-danger)]' : 'text-white'}`}
          >{nameB}</span
        >
      </div>
      <div class="group relative inline-flex items-stretch">
        <input
          type="number"
          min="0"
          class={stepperInputClass}
          value={b}
          oninput={(e) => handleInput('b', e)}
          onchange={commit}
          inputmode="numeric"
          disabled={!editable}
          readonly={!editable}
        />
        {#if editable}
          <div class={controlsClass} aria-hidden="false" role="group">
            <button
              type="button"
              class={controlButtonUpperClass}
              onclick={() => adjustScore('b', 1)}
              aria-label="Increase score"
            >
              <svg
                width="8"
                height="4"
                viewBox="0 0 10 6"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M1 5L5 1L9 5"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              class={controlButtonLowerClass}
              onclick={() => adjustScore('b', -1)}
              aria-label="Decrease score"
            >
              <svg
                width="8"
                height="4"
                viewBox="0 0 10 6"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M1 1L5 5L9 1"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
          </div>
        {/if}
      </div>
    </div>

    {#if footerVisible}
      <div
        class={compact
          ? 'mt-1 text-[10px] text-[var(--text-subtle)]'
          : 'mt-2 text-[11px] text-[var(--text-subtle)]'}
      >
        Best of {match.bo}
      </div>
    {/if}
  {/if}
</div>
