<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import type { CollectionPlayerJson } from '$lib/types/collection-player';
  import type { Role } from '$lib/types/player';
  import MembersRegistry from './_components/MembersRegistry.svelte';
  import {
    defaultDiscordGrantForm,
    defaultLinkForm,
    memberPeakRank,
    toggleMemberPlayerRole,
    type CollectionRole,
    type DiscordGrantForm,
    type LinkForm,
    type PersonRow,
    type PreferencePatch,
  } from './member-helpers';
  import {
    grantPendingMember,
    linkMemberPlayer,
    updateLocalMemberPreferences,
    updateMemberRole,
    updatePlayerPreferences,
  } from './members-client';
  import type { PageData } from './$types';

  const props = $props<{ data: PageData }>();
  let people = $state<PersonRow[]>(props.data.people ?? []);
  let savingKey = $state<string | null>(null);
  let rowErrors = $state<Record<string, string>>({});
  let rowMessages = $state<Record<string, string>>({});
  let linkForms = $state<Record<string, LinkForm>>({});
  let discordForms = $state<Record<string, DiscordGrantForm>>({});

  const viewerRole = $derived(
    (props.data.viewerRole ?? 'member') as CollectionRole,
  );

  $effect(() => {
    people = props.data.people ?? [];
  });

  function linkForm(row: PersonRow): LinkForm {
    return linkForms[row.key] ?? defaultLinkForm();
  }

  function setLinkForm(row: PersonRow, patch: Partial<LinkForm>) {
    linkForms = {
      ...linkForms,
      [row.key]: { ...linkForm(row), ...patch },
    };
  }

  function discordForm(row: PersonRow): DiscordGrantForm {
    return discordForms[row.key] ?? defaultDiscordGrantForm(row);
  }

  function setDiscordForm(row: PersonRow, patch: Partial<DiscordGrantForm>) {
    discordForms = {
      ...discordForms,
      [row.key]: { ...discordForm(row), ...patch },
    };
  }

  function setRowMessage(key: string, message: string) {
    rowMessages = { ...rowMessages, [key]: message };
    rowErrors = { ...rowErrors, [key]: '' };
  }

  function setRowError(key: string, message: string) {
    rowErrors = { ...rowErrors, [key]: message };
    rowMessages = { ...rowMessages, [key]: '' };
  }

  function replaceRowPlayer(puuid: string, player: CollectionPlayerJson) {
    people = people.map((row) => {
      if (row.player?.puuid !== puuid) return row;
      return {
        ...row,
        player,
        peakRank: player.peakRank ?? null,
        primaryRole: player.primaryRole ?? row.primaryRole,
        secondaryRole: player.secondaryRole ?? row.secondaryRole,
        displayName: row.kind === 'riot' ? player.riotId : row.displayName,
      };
    });
  }

  function replaceRowLocalPreferences(
    key: string,
    preference: {
      peakRank?: string | null;
      primaryRole?: Role | null;
      secondaryRole?: Role | null;
    },
  ) {
    people = people.map((row) =>
      row.key === key
        ? {
            ...row,
            peakRank:
              'peakRank' in preference
                ? (preference.peakRank ?? null)
                : row.peakRank,
            primaryRole: preference.primaryRole ?? row.primaryRole ?? 'N/A',
            secondaryRole:
              preference.secondaryRole ?? row.secondaryRole ?? 'N/A',
          }
        : row,
    );
  }

  async function setAccessRole(row: PersonRow, role: CollectionRole) {
    if (!row.userId || row.accessRole === role || savingKey) return;
    savingKey = `role:${row.key}`;
    setRowMessage(row.key, '');

    const result = await updateMemberRole(
      props.data.collectionId,
      row.userId,
      role,
    );
    if (result.ok) {
      people = people.map((entry) =>
        entry.key === row.key ? { ...entry, accessRole: role } : entry,
      );
      setRowMessage(row.key, 'Saved');
    } else {
      setRowError(row.key, result.error);
    }
    savingKey = null;
  }

  async function grantDiscordAccess(row: PersonRow) {
    const form = discordForm(row);
    if (!form.username.trim() || savingKey) return;
    savingKey = `discord:${row.key}`;
    setRowMessage(row.key, '');

    const result = await grantPendingMember(props.data.collectionId, form);
    if (result.ok) {
      setRowMessage(
        row.key,
        result.data.status === 'applied' ? 'Access saved' : 'Access pending',
      );
      await invalidateAll();
    } else {
      setRowError(row.key, result.error);
    }
    savingKey = null;
  }

  async function updatePreference(row: PersonRow, patch: PreferencePatch) {
    const player = row.player;
    if ((!player && !row.preferenceKey) || savingKey) return;
    savingKey = `prefs:${row.key}`;
    setRowMessage(row.key, '');

    const result = player
      ? await updatePlayerPreferences(
          props.data.collectionId,
          player.puuid,
          patch,
        )
      : await updateLocalMemberPreferences(props.data.collectionId, {
          subjectKey: row.preferenceKey ?? '',
          displayName: row.localName || row.displayName,
          ...patch,
        });

    if (result.ok) {
      if ('player' in result.data) {
        replaceRowPlayer(player?.puuid ?? '', result.data.player);
      } else if ('preference' in result.data) {
        replaceRowLocalPreferences(row.key, result.data.preference);
      }
      setRowMessage(row.key, 'Saved');
    } else {
      setRowError(row.key, result.error);
    }
    savingKey = null;
  }

  function togglePlayerRole(row: PersonRow, role: Role) {
    if (!row.preferenceKey || role === 'N/A') return;
    const next = toggleMemberPlayerRole(row, role);
    void updatePreference(row, {
      primaryRole: next[0] ?? 'N/A',
      secondaryRole: next[1] ?? 'N/A',
    });
  }

  async function linkPerson(row: PersonRow) {
    const form = linkForm(row);
    if (!form.riotId.trim() || savingKey) return;
    savingKey = `link:${row.key}`;
    setRowMessage(row.key, '');

    const result = await linkMemberPlayer(props.data.collectionId, {
      riotId: form.riotId,
      platformId: form.platformId,
      localName: row.localName || row.displayName,
      discordUserId: row.userId,
      peakRank: memberPeakRank(row) || null,
      primaryRole: row.primaryRole,
      secondaryRole: row.secondaryRole,
    });
    if (result.ok) {
      setRowMessage(row.key, 'Linked');
      linkForms = {
        ...linkForms,
        [row.key]: { riotId: '', platformId: form.platformId },
      };
      await invalidateAll();
    } else {
      setRowError(row.key, result.error);
    }
    savingKey = null;
  }

  async function syncPlayerRank(row: PersonRow) {
    const player = row.player;
    if (!player || savingKey) return;
    savingKey = `sync:${row.key}`;
    setRowMessage(row.key, '');

    const result = await linkMemberPlayer(props.data.collectionId, {
      riotId: player.riotId,
      platformId: player.platformId,
      localName: row.localName || player.gameName,
      discordUserId: row.userId,
      peakRank: memberPeakRank(row) || null,
      primaryRole: row.primaryRole,
      secondaryRole: row.secondaryRole,
    });
    if (result.ok) {
      replaceRowPlayer(player.puuid, result.data.player);
      setRowMessage(row.key, 'Current rank synced');
    } else {
      setRowError(row.key, result.error);
    }
    savingKey = null;
  }
</script>

<MembersRegistry
  {people}
  {viewerRole}
  canManageAccessRoles={Boolean(props.data.canManageAccessRoles)}
  canManagePlayerRegistry={Boolean(props.data.canManagePlayerRegistry)}
  {savingKey}
  {rowErrors}
  {rowMessages}
  {linkForms}
  {discordForms}
  onLinkFormChange={setLinkForm}
  onDiscordFormChange={setDiscordForm}
  onSetAccessRole={setAccessRole}
  onGrantDiscordAccess={grantDiscordAccess}
  onUpdatePreference={updatePreference}
  onTogglePlayerRole={togglePlayerRole}
  onLinkPerson={linkPerson}
  onSyncPlayer={syncPlayerRank}
/>
