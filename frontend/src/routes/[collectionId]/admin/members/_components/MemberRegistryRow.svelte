<script lang="ts">
  import AlertCircle from '@lucide/svelte/icons/alert-circle';
  import CheckCircle2 from '@lucide/svelte/icons/check-circle-2';
  import Info from '@lucide/svelte/icons/info';
  import RoleIcon from '$lib/components/draft/RoleIcon.svelte';
  import {
    COLLECTION_PLAYER_PLATFORM_OPTIONS,
    COLLECTION_PLAYER_RANK_OPTIONS,
  } from '$lib/types/collection-player';
  import type { RiotPlatformId } from '$lib/types/collection-player';
  import type { Role } from '$lib/types/player';
  import { getProfileIconUrl } from '$lib/utils/riot-assets';
  import { formatRiotIdForDisplay } from '$lib/utils/riot-links';
  import {
    ACCESS_ROLE_OPTIONS,
    PLAYER_ROLE_OPTIONS,
    canAssignMemberRole,
    memberPeakRank,
    memberPlayerRoles,
    memberStatus,
    personInitial,
    personName,
    type CollectionRole,
    type DiscordGrantForm,
    type LinkForm,
    type PersonRow,
    type PreferencePatch,
  } from '../member-helpers';

  const p = $props<{
    row: PersonRow;
    viewerRole: CollectionRole;
    canManageAccessRoles: boolean;
    canManagePlayerRegistry: boolean;
    savingKey: string | null;
    errorMessage?: string;
    successMessage?: string;
    linkForm: LinkForm;
    discordForm: DiscordGrantForm;
    onLinkFormChange: (patch: Partial<LinkForm>) => void;
    onDiscordFormChange: (patch: Partial<DiscordGrantForm>) => void;
    onSetAccessRole: (role: CollectionRole) => void;
    onGrantDiscordAccess: () => void;
    onUpdatePreference: (patch: PreferencePatch) => void;
    onTogglePlayerRole: (role: Role) => void;
    onLinkPerson: () => void;
    onSyncPlayer: () => void;
  }>();

  const row = $derived(p.row);
  const status = $derived(
    memberStatus(row, p.errorMessage ?? '', p.successMessage ?? ''),
  );
  const StatusIcon = $derived(
    status.icon === 'success'
      ? CheckCircle2
      : status.icon === 'info'
        ? Info
        : AlertCircle,
  );
  const selectedRoles = $derived(memberPlayerRoles(row));
  const peakRankOptions = COLLECTION_PLAYER_RANK_OPTIONS.filter(
    (rank) => rank !== 'Unranked',
  );

  function canAssign(nextRole: CollectionRole): boolean {
    return canAssignMemberRole({
      canManageAccessRoles: p.canManageAccessRoles,
      viewerRole: p.viewerRole,
      currentRole: row.accessRole as CollectionRole | null,
      nextRole,
      requireExistingRole: true,
    });
  }

  function canGrant(nextRole: CollectionRole): boolean {
    return canAssignMemberRole({
      canManageAccessRoles: p.canManageAccessRoles,
      viewerRole: p.viewerRole,
      currentRole: row.accessRole as CollectionRole | null,
      nextRole,
    });
  }
</script>

<article class="member-grid member-row">
  <div class="member-person-cell">
    {#if row.player?.profileIconId}
      <img
        class="member-avatar"
        src={getProfileIconUrl(row.player.profileIconId)}
        alt=""
      />
    {:else}
      <div class="member-avatar member-avatar--initial" aria-hidden="true">
        {personInitial(row)}
      </div>
    {/if}

    <div class="member-person-copy">
      <div class="member-name-line">
        <p>{personName(row)}</p>
        <span class={`member-status member-status--${status.tone}`}>
          <StatusIcon size={13} strokeWidth={2.4} aria-hidden="true" />
          {status.label}
        </span>
      </div>
    </div>
  </div>

  <div class="member-cell">
    {#if row.player}
      <div class="linked-riot">
        <p>{formatRiotIdForDisplay(row.player.riotId)}</p>
        <button
          type="button"
          class="member-sync-action"
          disabled={!p.canManagePlayerRegistry ||
            p.savingKey === `sync:${row.key}`}
          aria-label={`Sync current Riot rank for ${personName(row)}`}
          onclick={p.onSyncPlayer}
        >
          {p.savingKey === `sync:${row.key}` ? 'Syncing...' : 'Sync rank'}
        </button>
      </div>
    {:else}
      <div class="riot-link-form">
        <label class="sr-only" for={`riot-link-${row.key}`}>Riot ID</label>
        <input
          id={`riot-link-${row.key}`}
          class="member-input"
          value={p.linkForm.riotId}
          placeholder="Game Name#TAG"
          autocomplete="off"
          spellcheck="false"
          disabled={!p.canManagePlayerRegistry ||
            p.savingKey === `link:${row.key}`}
          oninput={(event) =>
            p.onLinkFormChange({
              riotId: (event.currentTarget as HTMLInputElement).value,
            })}
        />
        <label class="sr-only" for={`riot-platform-${row.key}`}>Region</label>
        <select
          id={`riot-platform-${row.key}`}
          class="ui-select member-input member-input--region"
          value={p.linkForm.platformId}
          disabled={!p.canManagePlayerRegistry ||
            p.savingKey === `link:${row.key}`}
          onchange={(event) =>
            p.onLinkFormChange({
              platformId: (event.currentTarget as HTMLSelectElement)
                .value as RiotPlatformId,
            })}
        >
          {#each COLLECTION_PLAYER_PLATFORM_OPTIONS as option}
            <option value={option.value}>{option.value}</option>
          {/each}
        </select>
        <button
          type="button"
          class="member-action"
          disabled={!p.canManagePlayerRegistry ||
            p.savingKey === `link:${row.key}` ||
            !p.linkForm.riotId.trim()}
          onclick={p.onLinkPerson}
        >
          {p.savingKey === `link:${row.key}` ? 'Linking...' : 'Link'}
        </button>
      </div>
    {/if}
  </div>

  <div class="member-cell">
    {#if row.userId && row.accessRole}
      <label class="sr-only" for={`access-role-${row.key}`}>
        Access role for {personName(row)}
      </label>
      <select
        id={`access-role-${row.key}`}
        class="ui-select member-input"
        value={row.accessRole}
        disabled={!p.canManageAccessRoles || p.savingKey === `role:${row.key}`}
        onchange={(event) =>
          p.onSetAccessRole(
            (event.currentTarget as HTMLSelectElement).value as CollectionRole,
          )}
      >
        {#each ACCESS_ROLE_OPTIONS as option}
          <option value={option.value} disabled={!canAssign(option.value)}>
            {option.label}
          </option>
        {/each}
      </select>
    {:else}
      <div class="discord-grant-form">
        <label class="sr-only" for={`discord-username-${row.key}`}>
          Discord username for {personName(row)}
        </label>
        <input
          id={`discord-username-${row.key}`}
          class="member-input"
          value={p.discordForm.username}
          placeholder="Discord username"
          autocomplete="off"
          spellcheck="false"
          disabled={!p.canManageAccessRoles ||
            p.savingKey === `discord:${row.key}`}
          oninput={(event) =>
            p.onDiscordFormChange({
              username: (event.currentTarget as HTMLInputElement).value,
            })}
        />
        <label class="sr-only" for={`discord-role-${row.key}`}>
          Discord access role for {personName(row)}
        </label>
        <select
          id={`discord-role-${row.key}`}
          class="ui-select member-input member-input--role"
          value={p.discordForm.role}
          disabled={!p.canManageAccessRoles ||
            p.savingKey === `discord:${row.key}`}
          onchange={(event) =>
            p.onDiscordFormChange({
              role: (event.currentTarget as HTMLSelectElement)
                .value as CollectionRole,
            })}
        >
          {#each ACCESS_ROLE_OPTIONS as option}
            <option value={option.value} disabled={!canGrant(option.value)}>
              {option.label}
            </option>
          {/each}
        </select>
        <button
          type="button"
          class="member-action"
          disabled={!p.canManageAccessRoles ||
            p.savingKey === `discord:${row.key}` ||
            !p.discordForm.username.trim() ||
            !canGrant(p.discordForm.role)}
          onclick={p.onGrantDiscordAccess}
        >
          {p.savingKey === `discord:${row.key}` ? 'Saving...' : 'Grant'}
        </button>
      </div>
    {/if}
  </div>

  <div class="member-cell member-rank-cell">
    {#if row.preferenceKey}
      <div class="member-stack-control">
        <label class="sr-only" for={`peak-rank-${row.key}`}>
          Peak rank for {personName(row)}
        </label>
        <select
          id={`peak-rank-${row.key}`}
          class="ui-select member-input member-input--rank"
          value={memberPeakRank(row)}
          disabled={!row.player ||
            !p.canManagePlayerRegistry ||
            p.savingKey === `prefs:${row.key}`}
          onchange={(event) =>
            p.onUpdatePreference({
              peakRank:
                (event.currentTarget as HTMLSelectElement).value || null,
            })}
        >
          <option value="">Select...</option>
          {#each peakRankOptions as rank}
            <option value={rank}>{rank}</option>
          {/each}
        </select>
        {#if row.player}
          <span class="member-cell-note">
            Current: {row.player.lastRank ?? 'Not synced'}
          </span>
        {:else}
          <span class="member-cell-note">Link Riot ID to set rank</span>
        {/if}
      </div>
    {/if}
  </div>

  <div class="member-cell member-roles-cell">
    {#if row.preferenceKey}
      <div class="member-stack-control">
        <div
          class="member-role-buttons"
          role="group"
          aria-label={`Roles for ${personName(row)}`}
        >
          {#each PLAYER_ROLE_OPTIONS.filter((role) => role !== 'N/A') as role}
            <button
              type="button"
              class:active={selectedRoles.includes(role)}
              aria-pressed={selectedRoles.includes(role)}
              disabled={!row.player ||
                !p.canManagePlayerRegistry ||
                p.savingKey === `prefs:${row.key}`}
              aria-label={`${role} role for ${personName(row)}`}
              onclick={() => p.onTogglePlayerRole(role)}
            >
              <RoleIcon {role} class="member-role-icon" />
            </button>
          {/each}
        </div>
        {#if !row.player}
          <span class="member-cell-note">Link Riot ID to set roles</span>
        {/if}
      </div>
    {/if}
  </div>
</article>

<style>
  .member-grid {
    display: grid;
    grid-template-columns:
      minmax(205px, 0.75fr) minmax(310px, 0.95fr) minmax(360px, 1.08fr)
      minmax(165px, 0.5fr) minmax(210px, 0.62fr);
    gap: 0.75rem;
    align-items: center;
  }

  .member-row {
    min-height: 4.6rem;
    border-bottom: 1px solid
      color-mix(in srgb, var(--border-default) 72%, transparent);
    padding: 0.72rem 1rem;
    transition:
      background-color 140ms ease,
      border-color 140ms ease;
  }

  .member-row:last-child {
    border-bottom: 0;
  }

  .member-row:hover {
    background: color-mix(in srgb, var(--text-default) 3.5%, transparent);
  }

  .member-person-cell {
    display: grid;
    min-width: 0;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 0.75rem;
  }

  .member-avatar {
    width: 2.45rem;
    height: 2.45rem;
    flex: none;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--surface-panel) 65%, black);
    object-fit: cover;
  }

  .member-avatar--initial {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: color-mix(in srgb, var(--color-accent) 12%, transparent);
    color: var(--color-accent-soft);
    font-size: 0.95rem;
    font-weight: 950;
  }

  .member-person-copy,
  .linked-riot,
  .member-cell {
    min-width: 0;
  }

  .linked-riot {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }

  .linked-riot p {
    flex: 1;
  }

  .member-name-line {
    display: flex;
    min-width: 0;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
  }

  .member-name-line p,
  .linked-riot p {
    min-width: 0;
    overflow: hidden;
    color: var(--text-default);
    font-size: 0.96rem;
    font-weight: 850;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .member-status {
    display: inline-flex;
    max-width: 100%;
    min-height: 1.35rem;
    align-items: center;
    gap: 0.3rem;
    overflow: hidden;
    border: 1px solid var(--border-default);
    border-radius: 999px;
    padding: 0 0.5rem;
    font-size: 0.68rem;
    font-weight: 950;
    line-height: 1;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .member-status :global(svg) {
    flex: none;
  }

  .member-status--success {
    border-color: var(--status-success-border);
    background: var(--status-success-bg);
    color: var(--status-success-text);
  }

  .member-status--neutral {
    color: var(--text-muted);
  }

  .member-status--danger {
    border-color: var(--status-danger-border);
    background: var(--status-danger-bg);
    color: var(--status-danger-text);
  }

  .riot-link-form,
  .discord-grant-form {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(4.7rem, auto) auto;
    gap: 0.45rem;
  }

  .discord-grant-form {
    grid-template-columns: minmax(0, 1fr) minmax(7rem, 0.48fr) auto;
  }

  .member-rank-cell {
    display: flex;
  }

  .member-stack-control {
    display: grid;
    width: 100%;
    min-width: 0;
    gap: 0.3rem;
  }

  .member-cell-note {
    overflow: hidden;
    color: var(--text-subtle);
    font-size: 0.68rem;
    font-weight: 760;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .member-role-buttons {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.35rem;
  }

  .member-input,
  .member-action,
  .member-sync-action,
  .member-role-buttons button {
    width: 100%;
    min-width: 0;
    height: 2.25rem;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--surface-panel) 72%, black);
    color: var(--text-default);
    font: inherit;
    font-size: 0.84rem;
    font-weight: 760;
    letter-spacing: 0;
  }

  .member-input {
    padding: 0 0.75rem;
  }

  .member-input--region,
  .member-input--rank,
  .member-input--role {
    padding-right: 0.5rem;
  }

  .member-input::placeholder {
    color: var(--text-subtle);
  }

  .member-input:focus,
  .member-action:focus-visible,
  .member-sync-action:focus-visible,
  .member-role-buttons button:focus-visible {
    border-color: color-mix(in srgb, var(--color-accent) 70%, transparent);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--color-accent) 25%, transparent),
      0 0 16px color-mix(in srgb, var(--color-accent) 12%, transparent);
    outline: none;
  }

  .member-action {
    width: auto;
    border-color: color-mix(in srgb, var(--color-accent) 45%, transparent);
    background: var(--color-accent);
    padding: 0 0.95rem;
    color: var(--surface-page);
    font-weight: 950;
    box-shadow: var(--shadow-accent);
  }

  .member-sync-action {
    width: auto;
    flex: none;
    padding: 0 0.7rem;
    color: var(--text-muted);
  }

  .member-sync-action:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--color-accent) 55%, transparent);
    color: var(--color-accent-soft);
  }

  .member-role-buttons button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    color: var(--text-muted);
  }

  .member-role-buttons button :global(.member-role-icon) {
    width: 1.15rem;
    height: 1.15rem;
    opacity: 0.72;
    filter: grayscale(0.15);
  }

  .member-role-buttons button.active {
    border-color: color-mix(in srgb, var(--color-accent) 70%, transparent);
    background: var(--color-accent);
    color: var(--surface-page);
    box-shadow: var(--shadow-accent);
  }

  .member-role-buttons button.active :global(.member-role-icon) {
    opacity: 1;
    filter: brightness(0.08);
  }

  .member-input:disabled,
  .member-action:disabled,
  .member-sync-action:disabled,
  .member-role-buttons button:disabled {
    cursor: not-allowed;
    opacity: 0.48;
  }

  @media (max-width: 1380px) {
    .member-grid {
      min-width: 1260px;
    }
  }

  @media (max-width: 760px) {
    .member-grid {
      min-width: 0;
      grid-template-columns: minmax(0, 1fr);
    }

    .member-row {
      gap: 0.75rem;
      align-items: stretch;
    }

    .riot-link-form {
      grid-template-columns: minmax(0, 1fr) minmax(4.7rem, auto);
    }

    .discord-grant-form {
      grid-template-columns: minmax(0, 1fr);
    }

    .riot-link-form .member-action,
    .discord-grant-form .member-action {
      grid-column: 1 / -1;
      justify-self: start;
    }
  }
</style>
