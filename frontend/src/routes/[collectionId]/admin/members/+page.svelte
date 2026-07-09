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

<style>
	.members-page {
		display: grid;
		gap: 1rem;
	}

	.member-registry {
		overflow: hidden;
		border: 1px solid var(--border-default);
		border-radius: 8px;
		background:
			linear-gradient(180deg, rgba(255, 255, 255, 0.035), rgba(255, 255, 255, 0.012)),
			rgba(12, 12, 15, 0.78);
		box-shadow: var(--shadow-panel);
	}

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
		border: 1px solid rgba(205, 211, 248, 0.18);
		border-radius: 999px;
		background: rgba(2, 3, 8, 0.5);
		color: var(--color-accent-soft);
		cursor: help;
		padding: 0;
	}

	.help-icon:focus-visible {
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-accent) 45%, transparent);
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
		border: 1px solid rgba(205, 211, 248, 0.18);
		border-radius: 8px;
		background: rgba(14, 13, 19, 0.98);
		box-shadow: 0 18px 34px rgba(0, 0, 0, 0.35);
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

	.member-list {
		display: grid;
	}

	.member-row {
		min-height: 4.6rem;
		border-bottom: 1px solid rgba(205, 211, 248, 0.1);
		padding: 0.72rem 1rem;
		transition:
			background-color 140ms ease,
			border-color 140ms ease;
	}

	.member-row:last-child {
		border-bottom: 0;
	}

	.member-row:hover {
		background: rgba(255, 255, 255, 0.035);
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
		border-radius: 8px;
		background: rgba(0, 0, 0, 0.35);
		object-fit: cover;
	}

	.member-avatar--initial {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		background: rgba(156, 106, 255, 0.12);
		color: var(--color-accent-soft);
		font-size: 0.95rem;
		font-weight: 950;
	}

	.member-person-copy,
	.linked-riot {
		min-width: 0;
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
		border: 1px solid var(--border-default);
		border-radius: 999px;
		padding: 0 0.5rem;
		font-size: 0.68rem;
		font-weight: 950;
		line-height: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.member-status :global(svg) {
		flex: none;
	}

	.member-status--success {
		border-color: rgba(94, 227, 161, 0.28);
		background: rgba(94, 227, 161, 0.08);
		color: #87f0bb;
	}

	.member-status--neutral {
		border-color: rgba(205, 211, 248, 0.18);
		background: rgba(205, 211, 248, 0.06);
		color: var(--text-muted);
	}

	.member-status--danger {
		border-color: rgba(255, 82, 119, 0.3);
		background: rgba(255, 82, 119, 0.08);
		color: #ff8eaa;
	}

	.member-cell {
		min-width: 0;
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
		min-width: 0;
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
	.member-role-buttons button {
		width: 100%;
		min-width: 0;
		height: 2.25rem;
		border: 1px solid rgba(205, 211, 248, 0.18);
		border-radius: 6px;
		background: rgba(2, 3, 8, 0.62);
		color: var(--text-default);
		font: inherit;
		font-size: 0.84rem;
		font-weight: 760;
		letter-spacing: 0;
	}

	.member-input {
		padding: 0 0.75rem;
	}

	.member-input--region {
		padding-right: 0.45rem;
	}

	.member-input--rank {
		padding-right: 0.55rem;
	}

	.member-input--role {
		padding-right: 0.5rem;
	}

	.member-input::placeholder {
		color: var(--text-subtle);
	}

	.member-input:focus,
	.member-action:focus-visible,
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
		color: #050208;
		font-weight: 950;
		box-shadow: var(--shadow-accent);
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
		color: #050208;
		box-shadow: var(--shadow-accent);
	}

	.member-role-buttons button.active :global(.member-role-icon) {
		opacity: 1;
		filter: brightness(0.08);
	}

	.member-input:disabled,
	.member-action:disabled,
	.member-role-buttons button:disabled {
		cursor: not-allowed;
		opacity: 0.48;
	}

	.member-empty {
		padding: 2.5rem 1rem;
		text-align: center;
		color: var(--text-muted);
		font-size: 0.9rem;
		font-weight: 750;
	}

	@media (max-width: 1380px) {
		.member-registry {
			overflow-x: auto;
		}

		.member-grid {
			min-width: 1260px;
		}
	}

	@media (max-width: 760px) {
		.member-registry {
			overflow: visible;
		}

		.member-grid,
		.member-grid--head {
			min-width: 0;
			grid-template-columns: minmax(0, 1fr);
		}

		.member-grid--head {
			display: none;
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
