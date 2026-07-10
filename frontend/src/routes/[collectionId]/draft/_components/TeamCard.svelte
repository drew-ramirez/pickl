<!-- Route-local draft team card. -->
<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import RoleIcon from '$lib/components/draft/RoleIcon.svelte';
  import type { Player, Role } from '$lib/types/player';
  import type { Team } from '$lib/utils/teams';
  import { coreRoles } from '$lib/utils/teams';
  import {
    createManualDraftPlayer,
    draftPlayerDisplayName,
    findDraftPlayerByExactRiotId,
    findDraftPlayerSuggestion,
    getDraftPlayerSuggestions,
  } from '$lib/utils/draft-page';

  export let team: Team;
  export let readOnly = false;
  export let assign: (role: Role, player: Player | null) => void;
  export let compact = true;
  export let shell = true;
  export let suggestions: Player[] = [];

  const orderDefault: Role[] = ['Top', 'Jungle', 'Middle', 'Bot', 'Support'];
  const rolesOrder: Role[] = (
    coreRoles?.length ? coreRoles : orderDefault
  ).filter((r) => orderDefault.includes(r as Role)) as Role[];
  let activeRole: Role | null = null;
  let draftValues: Partial<Record<Role, string>> = {};
  let skipNextBlurRole: Role | null = null;
  let activeRoleHasTyped = false;
  let activeQuery = '';

  $: activeOptions = activeRole
    ? activeRoleHasTyped && activeQuery.trim()
      ? getDraftPlayerSuggestions(suggestions, activeQuery, 6)
      : []
    : [];

  function rankOf(p: Player | null | undefined): string {
    if (!p) return '';
    const peak = (p as any).peakRank as string | undefined;
    const last = (p as any).lastRank as string | undefined;
    if (peak && !peak.toLowerCase().startsWith('never')) return peak;
    return last ?? 'Unranked';
  }

  function rowClassesByRank(rank?: string | null) {
    const r = (rank ?? '').toLowerCase();
    if (r.includes('challenger'))
      return 'border-[rgba(19,165,255,0.34)] bg-[rgba(19,165,255,0.055)]';
    if (r.includes('grandmaster'))
      return 'border-[rgba(255,0,72,0.34)] bg-[rgba(255,0,72,0.055)]';
    if (r.includes('master'))
      return 'border-[rgba(156,106,255,0.38)] bg-[rgba(156,106,255,0.07)]';
    if (r.includes('diamond')) return 'border-sky-400/35 bg-sky-400/5';
    if (r.includes('emerald')) return 'border-emerald-400/35 bg-emerald-400/5';
    if (r.includes('platinum')) return 'border-teal-400/35 bg-teal-400/5';
    if (r.includes('gold'))
      return 'border-[rgba(255,224,146,0.34)] bg-[rgba(255,224,146,0.055)]';
    if (r.includes('silver')) return 'border-stone-400/30 bg-stone-400/5';
    if (r.includes('bronze')) return 'border-orange-500/30 bg-orange-500/5';
    return 'border-[rgba(205,211,248,0.12)] bg-black/24';
  }

  function resolveDrop(e: DragEvent): Player | null {
    const dt = e.dataTransfer;
    if (!dt) return null;
    for (const t of ['application/x-player', 'application/json']) {
      const data = dt.getData(t);
      if (data) {
        try {
          const parsed = JSON.parse(data);
          if (parsed?.riotId) {
            return (
              findDraftPlayerSuggestion(suggestions, parsed.riotId) ??
              (parsed as Player)
            );
          }
        } catch {}
      }
    }
    const riotId = dt.getData('text/plain')?.trim();
    if (riotId) return findDraftPlayerSuggestion(suggestions, riotId);
    return null;
  }

  function onDrop(role: Role, e: DragEvent) {
    if (readOnly) return;
    e.preventDefault();
    const p = resolveDrop(e);
    if (p) assign(role, p);
  }

  function slotValue(role: Role): string {
    if (
      activeRole === role &&
      Object.prototype.hasOwnProperty.call(draftValues, role)
    ) {
      return draftValues[role] ?? '';
    }
    return draftPlayerDisplayName(team.slots[role]);
  }

  function setDraftValue(role: Role, value: string, hasTyped = false) {
    draftValues = { ...draftValues, [role]: value };
    activeRole = role;
    activeRoleHasTyped = hasTyped;
    activeQuery = hasTyped ? value : '';
  }

  function clearDraftValue(role: Role) {
    const { [role]: _, ...rest } = draftValues;
    draftValues = rest;
  }

  function focusSlot(role: Role) {
    if (
      activeRole === role &&
      Object.prototype.hasOwnProperty.call(draftValues, role)
    ) {
      return;
    }
    setDraftValue(role, draftPlayerDisplayName(team.slots[role]), false);
  }

  function commitSlot(role: Role, value: string) {
    if (readOnly) return;
    const trimmed = value.trim();
    clearDraftValue(role);
    activeRole = null;
    activeRoleHasTyped = false;
    activeQuery = '';

    if (!trimmed) {
      assign(role, null);
      return;
    }

    assign(
      role,
      findDraftPlayerByExactRiotId(suggestions, trimmed) ??
        findDraftPlayerSuggestion(suggestions, trimmed) ??
        createManualDraftPlayer(trimmed, role),
    );
  }

  function pickSuggestion(role: Role, player: Player) {
    if (readOnly) return;
    clearDraftValue(role);
    activeRole = null;
    activeRoleHasTyped = false;
    activeQuery = '';
    assign(role, player);
  }

  function clearSlot(role: Role) {
    if (readOnly) return;
    clearDraftValue(role);
    activeRole = null;
    activeRoleHasTyped = false;
    activeQuery = '';
    assign(role, null);
  }

  function handleInput(role: Role, event: Event) {
    const value = (event.currentTarget as HTMLInputElement).value;
    setDraftValue(role, value, true);

    const current = team.slots[role];
    const exactPlayer = findDraftPlayerByExactRiotId(suggestions, value);
    if (exactPlayer) {
      if (current?.riotId !== exactPlayer.riotId) {
        assign(role, exactPlayer);
      }
      return;
    }

    if (!value.trim() && current) {
      assign(role, null);
    }
  }

  function handleBlur(role: Role, event: FocusEvent) {
    if (skipNextBlurRole === role) {
      skipNextBlurRole = null;
      return;
    }
    commitSlot(role, (event.currentTarget as HTMLInputElement).value);
  }

  function handleKeydown(role: Role, event: KeyboardEvent) {
    if (readOnly) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      clearDraftValue(role);
      activeRole = null;
      activeRoleHasTyped = false;
      activeQuery = '';
      return;
    }

    if (event.key !== 'Enter') return;
    event.preventDefault();

    const firstSuggestion = activeRole === role ? activeOptions[0] : null;
    if (firstSuggestion) {
      pickSuggestion(role, firstSuggestion);
      return;
    } else {
      commitSlot(role, (event.currentTarget as HTMLInputElement).value);
    }
    skipNextBlurRole = role;
    (event.currentTarget as HTMLInputElement).blur();
  }

  const emptyRow =
    'group relative grid w-full grid-cols-[2.35rem_minmax(0,1fr)_1.4rem] items-center rounded-[5px] border border-dashed border-[rgba(205,211,248,0.16)] bg-black/20 transition-colors hover:border-[var(--color-accent)] hover:bg-[rgba(156,106,255,0.07)] focus-within:border-[var(--color-accent)]';
  const emptyPad = compact ? 'min-h-10 px-2 py-1' : 'min-h-11 px-3 py-1.5';

  const filledRowBase =
    'group relative grid w-full grid-cols-[2.35rem_minmax(0,1fr)_1.4rem] items-center rounded-[5px] border transition-colors hover:border-[rgba(156,106,255,0.42)] focus-within:border-[var(--color-accent)]';
  const filledPad = compact ? 'min-h-10 px-2 py-1' : 'min-h-11 px-3 py-1.5';
  const inputText = compact ? 'text-[13px]' : 'text-sm';
</script>

<div class={shell ? `surface-card ${compact ? 'p-2' : 'p-4'}` : ''}>
  <ul class="flex flex-col gap-2">
    {#each rolesOrder as role}
      {@const player = team.slots[role]}
      {@const options = activeRole === role ? activeOptions : []}
      {@const searchId = `${team.id}-${role}-suggestions`}
      <li>
        {#if player}
          <div
            role="group"
            class="{filledRowBase} {filledPad} {rowClassesByRank(
              rankOf(team.slots[role]),
            )}"
            aria-label="{role} slot assigned"
            ondragover={(e) => {
              if (!readOnly) e.preventDefault();
            }}
            ondrop={(e) => onDrop(role, e)}
          >
            <span class="slot-role-badge" title={role} aria-hidden="true">
              <RoleIcon {role} />
            </span>
            <div class="relative min-w-0">
              <input
                type="text"
                class="slot-player-input {inputText}"
                value={slotValue(role)}
                placeholder="Type or drop player"
                disabled={readOnly}
                autocomplete="off"
                spellcheck="false"
                role="combobox"
                aria-label="{role} player slot"
                aria-autocomplete="list"
                aria-haspopup="listbox"
                aria-expanded={activeRole === role && options.length > 0}
                aria-controls={searchId}
                onclick={(event) => {
                  event.stopPropagation();
                  focusSlot(role);
                }}
                onfocus={() => focusSlot(role)}
                oninput={(event) => handleInput(role, event)}
                onblur={(event) => handleBlur(role, event)}
                onkeydown={(event) => handleKeydown(role, event)}
              />
              {#if activeRole === role && options.length}
                <ul
                  id={searchId}
                  role="listbox"
                  class="slot-suggestions scrollbar-theme"
                >
                  {#each options as option}
                    <li
                      role="option"
                      aria-selected={option.riotId === player.riotId}
                    >
                      <button
                        type="button"
                        onmousedown={(event) => event.preventDefault()}
                        onclick={() => pickSuggestion(role, option)}
                      >
                        <span>{draftPlayerDisplayName(option)}</span>
                      </button>
                    </li>
                  {/each}
                </ul>
              {/if}
            </div>

            <button
              type="button"
              class="inline-flex h-5 w-5 items-center justify-center rounded border border-black/50 bg-black/50 text-white/50 hover:border-[var(--status-danger-border)] hover:text-[var(--status-danger-text)] disabled:opacity-50"
              onclick={() => clearSlot(role)}
              disabled={readOnly}
              aria-label="Clear {role} slot"
              title="Clear"
            >
              <X size={12} strokeWidth={2.4} />
            </button>
          </div>
        {:else}
          <div
            role="group"
            class="{emptyRow} {emptyPad}"
            aria-label="{role} slot empty"
            ondragover={(e) => {
              if (!readOnly) e.preventDefault();
            }}
            ondrop={(e) => onDrop(role, e)}
          >
            <span class="slot-role-badge" title={role} aria-hidden="true">
              <RoleIcon {role} />
            </span>
            <div class="relative min-w-0">
              <input
                type="text"
                class="slot-player-input slot-player-input--empty {inputText}"
                value={slotValue(role)}
                placeholder="Type or drop player"
                disabled={readOnly}
                autocomplete="off"
                spellcheck="false"
                role="combobox"
                aria-label="{role} player slot"
                aria-autocomplete="list"
                aria-haspopup="listbox"
                aria-expanded={activeRole === role && options.length > 0}
                aria-controls={searchId}
                onclick={(event) => {
                  event.stopPropagation();
                  focusSlot(role);
                }}
                onfocus={() => focusSlot(role)}
                oninput={(event) => handleInput(role, event)}
                onblur={(event) => handleBlur(role, event)}
                onkeydown={(event) => handleKeydown(role, event)}
              />
              {#if activeRole === role && options.length}
                <ul
                  id={searchId}
                  role="listbox"
                  class="slot-suggestions scrollbar-theme"
                >
                  {#each options as option}
                    <li role="option" aria-selected={false}>
                      <button
                        type="button"
                        onmousedown={(event) => event.preventDefault()}
                        onclick={() => pickSuggestion(role, option)}
                      >
                        <span>{draftPlayerDisplayName(option)}</span>
                      </button>
                    </li>
                  {/each}
                </ul>
              {/if}
            </div>
            <span aria-hidden="true"></span>
          </div>
        {/if}
      </li>
    {/each}
  </ul>
</div>

<style>
  .slot-role-badge {
    display: inline-flex;
    width: 1.65rem;
    height: 1.65rem;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(205, 211, 248, 0.12);
    border-radius: 5px;
    background: rgba(205, 211, 248, 0.055);
    padding: 0.32rem;
    opacity: 0.88;
  }

  .slot-player-input {
    width: 100%;
    min-width: 0;
    height: 1.85rem;
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 5px;
    background: rgba(244, 247, 251, 0.96);
    padding: 0 0.5rem;
    color: #17202d;
    font: inherit;
    font-weight: 850;
    line-height: 1;
    outline: none;
  }

  .slot-player-input::placeholder {
    color: rgba(23, 32, 45, 0.5);
  }

  .slot-player-input:focus {
    border-color: color-mix(in srgb, var(--color-accent) 70%, transparent);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--color-accent) 24%, transparent),
      0 0 18px color-mix(in srgb, var(--color-accent) 12%, transparent);
  }

  .slot-player-input:disabled {
    cursor: not-allowed;
    opacity: 0.64;
  }

  .slot-player-input--empty {
    font-weight: 750;
  }

  .slot-suggestions {
    position: absolute;
    isolation: isolate;
    z-index: 3000;
    top: calc(100% + 0.25rem);
    left: 0;
    width: min(18rem, 78vw);
    min-width: 100%;
    max-height: 14rem;
    overflow: auto;
    border: 1px solid rgba(205, 211, 248, 0.22);
    border-radius: 6px;
    background: #090a12;
    padding: 0.25rem;
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.38);
  }

  .slot-suggestions button {
    display: grid;
    width: 100%;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.1rem;
    border-radius: 4px;
    padding: 0.4rem 0.5rem;
    text-align: left;
  }

  .slot-suggestions button:hover,
  .slot-suggestions button:focus-visible {
    background: rgba(156, 106, 255, 0.16);
    outline: none;
  }

  .slot-suggestions span {
    overflow: hidden;
    color: var(--text-default);
    font-size: 0.78rem;
    font-weight: 850;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
