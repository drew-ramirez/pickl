<script lang="ts">
  import type { Player, Role } from '$lib/types/player';
  import { captainOf, draftPlayerDisplayName } from '$lib/utils/draft-page';
  import { toOpggMultiUrl } from '$lib/utils/riot-links';
  import type { Team } from '$lib/utils/teams';
  import TeamCard from './TeamCard.svelte';

  const p = $props<{
    teams: Team[];
    playerPool: Player[];
    canEdit: boolean;
    onRemoveTeam: (index: number) => void;
    onRenameTeam: (index: number, value: string) => void;
    onAssign: (teamIndex: number, role: Role, player: Player | null) => void;
  }>();

  const defaultTeamName = (index: number) => `Team ${index + 1}`;

  function teamNameInputValue(team: Team, index: number) {
    const fallback = defaultTeamName(index);
    return team.name?.trim().toLowerCase() === fallback.toLowerCase()
      ? ''
      : team.name;
  }

  function commitTeamName(index: number, event: Event) {
    p.onRenameTeam(index, (event.currentTarget as HTMLInputElement).value);
  }

  function handleTeamNameKeydown(index: number, event: KeyboardEvent) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    commitTeamName(index, event);
    (event.currentTarget as HTMLInputElement).blur();
  }
</script>

<section class="draft-team-grid">
  {#each p.teams as team, index}
    {@const captain = captainOf(team)}
    {@const multiSearchUrl = toOpggMultiUrl(team)}
    <article class="draft-team-card surface-card">
      <header class="mb-3 flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <label class="team-name-field">
            <span class="sr-only">Team {index + 1} name</span>
            <input
              type="text"
              value={teamNameInputValue(team, index)}
              placeholder={defaultTeamName(index)}
              disabled={!p.canEdit}
              autocomplete="off"
              spellcheck="false"
              onblur={(event) => commitTeamName(index, event)}
              onkeydown={(event) => handleTeamNameKeydown(index, event)}
            />
          </label>
          <p class="mt-1 truncate text-xs text-[var(--text-muted)]">
            Captain:
            <span class="font-semibold text-[var(--color-accent-soft)]">
              {captain ? draftPlayerDisplayName(captain) : 'Unassigned'}
            </span>
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-1">
          {#if multiSearchUrl}
            <a
              class="ui-button ui-button--secondary ui-button--icon ui-button--xs"
              href={multiSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open OP.GG multi-search for {team.name}"
              draggable="false"
              onmousedown={(event) => event.stopPropagation()}
              onclick={(event) => event.stopPropagation()}
              ondragstart={(event) => event.stopPropagation()}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle
                  cx="11"
                  cy="11"
                  r="7"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                />
                <path
                  d="m20 20-3.35-3.35"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                />
              </svg>
            </a>
          {:else}
            <span
              class="ui-button ui-button--secondary ui-button--icon ui-button--xs"
              aria-hidden="true"
            >
              <svg width="12" height="12" viewBox="0 0 24 24">
                <circle
                  cx="11"
                  cy="11"
                  r="7"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                />
                <path
                  d="m20 20-3.35-3.35"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                />
              </svg>
            </span>
          {/if}

          <button
            type="button"
            class="ui-button ui-button--ghost ui-button--icon ui-button--xs"
            onclick={() => p.onRemoveTeam(index)}
            disabled={!p.canEdit || p.teams.length <= 1}
            aria-label="Remove {team.name}"
            title="Remove team"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M5 12h14"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </div>
      </header>

      <TeamCard
        {team}
        suggestions={p.playerPool}
        compact
        shell={false}
        readOnly={!p.canEdit}
        assign={(role, player) => p.onAssign(index, role, player)}
      />
    </article>
  {/each}
</section>

<style>
  .draft-team-grid {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.7rem;
    overflow: visible;
  }

  .draft-team-card {
    display: flex;
    width: 100%;
    min-width: 0;
    min-height: 17rem;
    flex-direction: column;
    overflow: visible;
    padding: 0.75rem;
    transition: border-color 150ms ease;
  }

  .draft-team-card:hover {
    border-color: color-mix(in srgb, var(--color-accent) 42%, transparent);
  }

  .team-name-field {
    display: block;
    min-width: 0;
  }

  .team-name-field input {
    width: 100%;
    min-width: 0;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    background: rgba(244, 247, 251, 0.96);
    padding: 0.38rem 0.55rem;
    color: #17202d;
    font: inherit;
    font-size: 0.88rem;
    font-weight: 850;
    line-height: 1.1;
  }

  .team-name-field input:focus {
    border-color: var(--color-accent);
    box-shadow: 0 0 0 1px
      color-mix(in srgb, var(--color-accent) 24%, transparent);
    outline: none;
  }

  .team-name-field input:disabled {
    cursor: not-allowed;
    opacity: 0.72;
  }

  .team-name-field input::placeholder {
    color: rgba(23, 32, 45, 0.48);
  }

  @media (min-width: 1024px) {
    .draft-team-card {
      flex: 0 1 calc((100% - 1.4rem) / 3);
    }
  }
</style>
