<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import AlertCircle from '@lucide/svelte/icons/alert-circle';
	import CheckCircle2 from '@lucide/svelte/icons/check-circle-2';
	import Info from '@lucide/svelte/icons/info';
	import {
		COLLECTION_PLAYER_PLATFORM_OPTIONS,
		COLLECTION_PLAYER_RANK_OPTIONS,
		DEFAULT_RIOT_PLATFORM_ID,
		type CollectionPlayerJson,
		type RiotPlatformId
	} from '$lib/types/collection-player';
	import RoleIcon from '$lib/components/draft/RoleIcon.svelte';
	import type { Role } from '$lib/types/player';
	import { formatRiotIdForDisplay } from '$lib/utils/riot-links';
	import { getProfileIconUrl } from '$lib/utils/riot-assets';
	import type { PageData } from './$types';

	type CollectionRole = 'owner' | 'admin' | 'manager' | 'member';
	type PersonRow = PageData['people'][number];
	type LinkForm = { riotId: string; platformId: RiotPlatformId };
	type DiscordGrantForm = { username: string; role: CollectionRole };

	const props = $props<{ data: PageData }>();
	let people = $state<PersonRow[]>(props.data.people ?? []);
	let savingKey = $state<string | null>(null);
	let rowErrors = $state<Record<string, string>>({});
	let rowMessages = $state<Record<string, string>>({});
	let linkForms = $state<Record<string, LinkForm>>({});
	let discordForms = $state<Record<string, DiscordGrantForm>>({});

	$effect(() => {
		people = props.data.people ?? [];
	});

	const riotLinkHelp = 'Add a Riot ID when this name should match uploads and draft tools.';
	const accessHelp =
		'Add a Discord username only when this person needs Manager+ collection permissions. They get the role after logging in with Discord.';
	const peakRankHelp = 'Use this to override/autoset their skill level for draft boards and inhouse balance.';
	const rolesHelp = 'Pick the roles they usually play. Multiple roles can be active.';

	const accessRoleOptions: Array<{ value: CollectionRole; label: string }> = [
		{ value: 'owner', label: 'Owner' },
		{ value: 'admin', label: 'Admin' },
		{ value: 'manager', label: 'Manager' },
		{ value: 'member', label: 'Member' }
	];

	const playerRoleOptions: Role[] = ['N/A', 'Top', 'Jungle', 'Middle', 'Bot', 'Support'];

	const roleRank: Record<CollectionRole, number> = {
		member: 0,
		manager: 1,
		admin: 2,
		owner: 3
	};

	const viewerRole = $derived((props.data.viewerRole ?? 'member') as CollectionRole);

	function personName(row: PersonRow) {
		return row.displayName || row.player?.riotId || row.localName || 'Unknown';
	}

	function personInitial(row: PersonRow) {
		return personName(row).trim().charAt(0).toUpperCase() || '?';
	}

	function rowStatus(row: PersonRow) {
		if (rowErrors[row.key]) {
			return { label: rowErrors[row.key], tone: 'danger' as const, icon: AlertCircle };
		}
		if (rowMessages[row.key]) {
			return { label: rowMessages[row.key], tone: 'success' as const, icon: CheckCircle2 };
		}
		if (row.player) {
			return { label: 'Riot linked', tone: 'success' as const, icon: CheckCircle2 };
		}
		if (row.kind === 'pending') {
			return { label: 'Discord pending', tone: 'neutral' as const, icon: Info };
		}
		return { label: 'Needs Riot ID', tone: 'danger' as const, icon: AlertCircle };
	}

	function rowPeakRank(row: PersonRow) {
		return row.player?.peakRank ?? row.peakRank ?? 'Unranked';
	}

	function playerRoles(row: PersonRow): Role[] {
		const roles: Role[] = [];
		for (const role of [
			row.player?.primaryRole ?? row.primaryRole,
			row.player?.secondaryRole ?? row.secondaryRole
		]) {
			if (!role || role === 'N/A' || roles.includes(role)) continue;
			roles.push(role);
		}
		return roles;
	}

	function togglePlayerRole(row: PersonRow, role: Role) {
		if (!row.preferenceKey || role === 'N/A') return;
		const current = playerRoles(row);
		const next = current.includes(role)
			? current.filter((selectedRole) => selectedRole !== role)
			: [...current.slice(-1), role];

		void updatePreference(row, {
			primaryRole: next[0] ?? 'N/A',
			secondaryRole: next[1] ?? 'N/A'
		});
	}

	function canAssign(row: PersonRow, nextRole: CollectionRole) {
		if (!props.data.canManageAccessRoles || !row.accessRole) return false;
		if (viewerRole === 'owner') return true;
		if (viewerRole !== 'admin') return false;
		if (row.accessRole === 'owner') return false;
		return nextRole !== 'owner' && roleRank[nextRole] <= roleRank.admin;
	}

	function canGrant(row: PersonRow, nextRole: CollectionRole) {
		if (!props.data.canManageAccessRoles) return false;
		if (viewerRole === 'owner') return true;
		if (viewerRole !== 'admin') return false;
		if (row.accessRole === 'owner') return false;
		return nextRole !== 'owner' && roleRank[nextRole] <= roleRank.admin;
	}

	function linkForm(row: PersonRow): LinkForm {
		return linkForms[row.key] ?? { riotId: '', platformId: DEFAULT_RIOT_PLATFORM_ID };
	}

	function setLinkForm(row: PersonRow, patch: Partial<LinkForm>) {
		linkForms = {
			...linkForms,
			[row.key]: {
				...linkForm(row),
				...patch
			}
		};
	}

	function defaultDiscordGrantForm(row: PersonRow): DiscordGrantForm {
		return {
			username: row.pendingUsername ?? '',
			role: (row.accessRole as CollectionRole | null) ?? 'member'
		};
	}

	function discordForm(row: PersonRow): DiscordGrantForm {
		return discordForms[row.key] ?? defaultDiscordGrantForm(row);
	}

	function setDiscordForm(row: PersonRow, patch: Partial<DiscordGrantForm>) {
		discordForms = {
			...discordForms,
			[row.key]: {
				...discordForm(row),
				...patch
			}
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
			if (row.player?.puuid === puuid) {
				return {
					...row,
					player,
					peakRank: player.peakRank ?? row.peakRank,
					primaryRole: player.primaryRole ?? row.primaryRole,
					secondaryRole: player.secondaryRole ?? row.secondaryRole,
					displayName: row.kind === 'riot' ? player.riotId : row.displayName
				};
			}
			return row;
		});
	}

	function replaceRowLocalPreferences(
		key: string,
		preference: { peakRank?: string | null; primaryRole?: Role | null; secondaryRole?: Role | null }
	) {
		people = people.map((row) =>
			row.key === key
				? {
						...row,
						peakRank: preference.peakRank ?? row.peakRank ?? 'Unranked',
						primaryRole: preference.primaryRole ?? row.primaryRole ?? 'N/A',
						secondaryRole: preference.secondaryRole ?? row.secondaryRole ?? 'N/A'
					}
				: row
		);
	}

	async function setAccessRole(row: PersonRow, role: CollectionRole) {
		if (!row.userId || row.accessRole === role || !canAssign(row, role)) return;

		savingKey = `role:${row.key}`;
		setRowMessage(row.key, '');

		try {
			const response = await fetch(
				`/api/collections/${encodeURIComponent(props.data.collectionId)}/members/${encodeURIComponent(
					row.userId
				)}/role`,
				{
					method: 'PUT',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ role })
				}
			);
			const body = await response.json();
			if (!response.ok) {
				throw new Error(body?.error ?? 'Failed to update access role.');
			}
			people = people.map((entry) =>
				entry.key === row.key ? { ...entry, accessRole: role } : entry
			);
			setRowMessage(row.key, 'Saved');
		} catch (err) {
			setRowError(row.key, err instanceof Error ? err.message : 'Failed to update access role.');
		} finally {
			savingKey = null;
		}
	}

	async function grantDiscordAccess(row: PersonRow) {
		const form = discordForm(row);
		if (!form.username.trim() || savingKey || !canGrant(row, form.role)) return;

		savingKey = `discord:${row.key}`;
		setRowMessage(row.key, '');

		try {
			const response = await fetch(
				`/api/collections/${encodeURIComponent(props.data.collectionId)}/members/pending`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						username: form.username,
						role: form.role
					})
				}
			);
			const body = await response.json();
			if (!response.ok) {
				throw new Error(body?.error ?? 'Failed to save Discord access.');
			}
			setRowMessage(row.key, body?.data?.status === 'applied' ? 'Access saved' : 'Access pending');
			await invalidateAll();
		} catch (err) {
			setRowError(row.key, err instanceof Error ? err.message : 'Failed to save Discord access.');
		} finally {
			savingKey = null;
		}
	}

	async function updatePreference(
		row: PersonRow,
		patch: Partial<{
			peakRank: string | null;
			lastRank: string | null;
			primaryRole: Role;
			secondaryRole: Role;
			discordUserId: string | null;
		}>,
		options: { reload?: boolean } = {}
	) {
		const player = row.player;
		if ((!player && !row.preferenceKey) || savingKey) return;

		savingKey = `prefs:${row.key}`;
		setRowMessage(row.key, '');

		try {
			const response = player
				? await fetch(
						`/api/collections/${encodeURIComponent(props.data.collectionId)}/players/${encodeURIComponent(
							player.puuid
						)}/preferences`,
						{
							method: 'PATCH',
							headers: { 'Content-Type': 'application/json' },
							body: JSON.stringify(patch)
						}
					)
				: await fetch(
						`/api/collections/${encodeURIComponent(props.data.collectionId)}/members/preferences`,
						{
							method: 'PATCH',
							headers: { 'Content-Type': 'application/json' },
							body: JSON.stringify({
								subjectKey: row.preferenceKey,
								displayName: row.localName || row.displayName,
								...patch
							})
						}
					);
			const body = await response.json();
			if (!response.ok) {
				throw new Error(body?.error ?? 'Failed to update player preferences.');
			}
			if (player && body?.data?.player) {
				replaceRowPlayer(player.puuid, body.data.player);
			}
			if (body?.data?.preference) {
				replaceRowLocalPreferences(row.key, body.data.preference);
			}
			setRowMessage(row.key, 'Saved');
			if (options.reload) {
				await invalidateAll();
			}
		} catch (err) {
			setRowError(
				row.key,
				err instanceof Error ? err.message : 'Failed to update player preferences.'
			);
		} finally {
			savingKey = null;
		}
	}

	async function linkPerson(row: PersonRow) {
		const form = linkForm(row);
		if (!form.riotId.trim() || savingKey) return;

		savingKey = `link:${row.key}`;
		setRowMessage(row.key, '');

		try {
			const response = await fetch(
				`/api/collections/${encodeURIComponent(props.data.collectionId)}/players/link`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						riotId: form.riotId,
						platformId: form.platformId,
						localName: row.localName || row.displayName,
						discordUserId: row.userId,
						peakRank: rowPeakRank(row),
						primaryRole: row.primaryRole,
						secondaryRole: row.secondaryRole
					})
				}
			);
			const body = await response.json();
			if (!response.ok) {
				throw new Error(body?.error ?? 'Failed to link Riot ID.');
			}
			setRowMessage(row.key, 'Linked');
			linkForms = {
				...linkForms,
				[row.key]: { riotId: '', platformId: form.platformId }
			};
			await invalidateAll();
		} catch (err) {
			setRowError(row.key, err instanceof Error ? err.message : 'Failed to link Riot ID.');
		} finally {
			savingKey = null;
		}
	}
</script>

<section class="members-page" aria-label="Collection members">
	<h1 class="sr-only">Members</h1>

	<section class="member-registry" aria-label="Collection people registry">
		<div class="member-grid member-grid--head">
			<span>Person</span>
			<span>
				Riot Link
				<span class="help-tooltip">
					<button
						type="button"
						class="help-icon"
						aria-label="Riot link help"
						aria-describedby="riot-link-help"
					>
						<Info size={15} strokeWidth={2.3} />
					</button>
					<span id="riot-link-help" class="help-tooltip__bubble" role="tooltip">
						{riotLinkHelp}
					</span>
				</span>
			</span>
			<span>
				Access
				<span class="help-tooltip">
					<button
						type="button"
						class="help-icon"
						aria-label="Access help"
						aria-describedby="access-help"
					>
						<Info size={15} strokeWidth={2.3} />
					</button>
					<span id="access-help" class="help-tooltip__bubble" role="tooltip">
						{accessHelp}
					</span>
				</span>
			</span>
			<span>
				Peak Rank
				<span class="help-tooltip help-tooltip--right">
					<button
						type="button"
						class="help-icon"
						aria-label="Peak rank help"
						aria-describedby="peak-rank-help"
					>
						<Info size={15} strokeWidth={2.3} />
					</button>
					<span id="peak-rank-help" class="help-tooltip__bubble" role="tooltip">
						{peakRankHelp}
					</span>
				</span>
			</span>
			<span>
				Roles
				<span class="help-tooltip help-tooltip--right">
					<button
						type="button"
						class="help-icon"
						aria-label="Role help"
						aria-describedby="roles-help"
					>
						<Info size={15} strokeWidth={2.3} />
					</button>
					<span id="roles-help" class="help-tooltip__bubble" role="tooltip">
						{rolesHelp}
					</span>
				</span>
			</span>
		</div>

		{#if people.length === 0}
			<div class="member-empty">No members or player names found.</div>
		{:else}
			<div class="member-list">
				{#each people as row (row.key)}
					{@const status = rowStatus(row)}
					{@const StatusIcon = status.icon}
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
										<StatusIcon size={13} strokeWidth={2.4} />
										{status.label}
									</span>
								</div>
							</div>
						</div>

						<div class="member-cell">
							{#if row.player}
								<div class="linked-riot">
									<p>{formatRiotIdForDisplay(row.player.riotId)}</p>
								</div>
							{:else}
								<div class="riot-link-form">
									<label class="sr-only" for={`riot-link-${row.key}`}>Riot ID</label>
									<input
										id={`riot-link-${row.key}`}
										class="member-input"
										value={linkForm(row).riotId}
										placeholder="Game Name#TAG"
										autocomplete="off"
										spellcheck="false"
										disabled={!props.data.canManagePlayerRegistry ||
											savingKey === `link:${row.key}`}
										oninput={(event) =>
											setLinkForm(row, {
												riotId: (event.currentTarget as HTMLInputElement).value
											})}
									/>
									<label class="sr-only" for={`riot-platform-${row.key}`}>Region</label>
									<select
										id={`riot-platform-${row.key}`}
										class="member-input member-input--region"
										value={linkForm(row).platformId}
										disabled={!props.data.canManagePlayerRegistry ||
											savingKey === `link:${row.key}`}
										onchange={(event) =>
											setLinkForm(row, {
												platformId: (event.currentTarget as HTMLSelectElement)
													.value as RiotPlatformId
											})}
									>
										{#each COLLECTION_PLAYER_PLATFORM_OPTIONS as option}
											<option value={option.value}>{option.value}</option>
										{/each}
									</select>
									<button
										type="button"
										class="member-action"
										disabled={!props.data.canManagePlayerRegistry ||
											savingKey === `link:${row.key}` ||
											!linkForm(row).riotId.trim()}
										onclick={() => linkPerson(row)}
									>
										{savingKey === `link:${row.key}` ? 'Linking...' : 'Link'}
									</button>
								</div>
							{/if}
						</div>

						<div class="member-cell">
							{#if row.userId && row.accessRole}
								<label class="sr-only" for={`access-role-${row.key}`}
									>Access role for {personName(row)}</label
								>
								<select
									id={`access-role-${row.key}`}
									class="member-input"
									value={row.accessRole}
									disabled={!props.data.canManageAccessRoles || savingKey === `role:${row.key}`}
									onchange={(event) =>
										setAccessRole(
											row,
											(event.currentTarget as HTMLSelectElement).value as CollectionRole
										)}
								>
									{#each accessRoleOptions as option}
										<option value={option.value} disabled={!canAssign(row, option.value)}>
											{option.label}
										</option>
									{/each}
								</select>
							{:else}
								<div class="discord-grant-form">
									<label class="sr-only" for={`discord-username-${row.key}`}
										>Discord username for {personName(row)}</label
									>
									<input
										id={`discord-username-${row.key}`}
										class="member-input"
										value={discordForm(row).username}
										placeholder="Discord username"
										autocomplete="off"
										spellcheck="false"
										disabled={!props.data.canManageAccessRoles ||
											savingKey === `discord:${row.key}`}
										oninput={(event) =>
											setDiscordForm(row, {
												username: (event.currentTarget as HTMLInputElement).value
											})}
									/>
									<label class="sr-only" for={`discord-role-${row.key}`}
										>Discord access role for {personName(row)}</label
									>
									<select
										id={`discord-role-${row.key}`}
										class="member-input member-input--role"
										value={discordForm(row).role}
										disabled={!props.data.canManageAccessRoles ||
											savingKey === `discord:${row.key}`}
										onchange={(event) =>
											setDiscordForm(row, {
												role: (event.currentTarget as HTMLSelectElement).value as CollectionRole
											})}
									>
										{#each accessRoleOptions as option}
											<option value={option.value} disabled={!canGrant(row, option.value)}>
												{option.label}
											</option>
										{/each}
									</select>
									<button
										type="button"
										class="member-action"
										disabled={!props.data.canManageAccessRoles ||
											savingKey === `discord:${row.key}` ||
											!discordForm(row).username.trim() ||
											!canGrant(row, discordForm(row).role)}
										onclick={() => grantDiscordAccess(row)}
									>
										{savingKey === `discord:${row.key}` ? 'Saving...' : 'Grant'}
									</button>
								</div>
							{/if}
						</div>

						<div class="member-cell member-rank-cell">
							{#if row.preferenceKey}
								<div class="member-stack-control">
									<label class="sr-only" for={`peak-rank-${row.key}`}
										>Peak rank for {personName(row)}</label
									>
									<select
										id={`peak-rank-${row.key}`}
										class="member-input member-input--rank"
										value={rowPeakRank(row)}
										disabled={!props.data.canManagePlayerRegistry ||
											savingKey === `prefs:${row.key}`}
										onchange={(event) =>
											updatePreference(row, {
												peakRank: (event.currentTarget as HTMLSelectElement).value
											})}
									>
										{#each COLLECTION_PLAYER_RANK_OPTIONS as rank}
											<option value={rank}>{rank}</option>
										{/each}
									</select>
									{#if !row.player}
										<span class="member-cell-note">No Riot ID linked</span>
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
										{#each playerRoleOptions.filter((role) => role !== 'N/A') as role}
											<button
												type="button"
												class:active={playerRoles(row).includes(role)}
												aria-pressed={playerRoles(row).includes(role)}
												disabled={!props.data.canManagePlayerRegistry ||
													savingKey === `prefs:${row.key}`}
												aria-label={`${role} role for ${personName(row)}`}
												onclick={() => togglePlayerRole(row, role)}
											>
												<RoleIcon {role} class="member-role-icon" />
											</button>
										{/each}
									</div>
									{#if !row.player}
										<span class="member-cell-note">Saved locally until linked</span>
									{/if}
								</div>
							{/if}
						</div>
					</article>
				{/each}
			</div>
		{/if}
	</section>
</section>
