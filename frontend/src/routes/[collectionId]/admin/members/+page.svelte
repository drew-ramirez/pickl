<script lang="ts">
	import type { PageData } from './$types';

	type CollectionRole = 'owner' | 'admin' | 'manager' | 'member';
	type Member = PageData['members'][number];

	const props = $props<{ data: PageData }>();
	let members = $state<Member[]>(props.data.members);
	let savingUserId = $state<string | null>(null);
	let rowErrors = $state<Record<string, string>>({});
	let rowMessages = $state<Record<string, string>>({});

	const roleOptions: Array<{ value: CollectionRole; label: string }> = [
		{ value: 'owner', label: 'Owner' },
		{ value: 'admin', label: 'Admin' },
		{ value: 'manager', label: 'Manager' },
		{ value: 'member', label: 'Member' }
	];

	const roleRank: Record<CollectionRole, number> = {
		member: 0,
		manager: 1,
		admin: 2,
		owner: 3
	};

	const viewerRole = $derived((props.data.viewer.role ?? 'member') as CollectionRole);
	const canAssign = (member: Member, nextRole: CollectionRole) => {
		if (viewerRole === 'owner') return true;
		if (viewerRole !== 'admin') return false;
		if (member.role === 'owner') return false;
		return nextRole !== 'owner' && roleRank[nextRole] <= roleRank.admin;
	};

	async function setRole(member: Member, role: CollectionRole) {
		if (member.role === role || !canAssign(member, role)) return;

		savingUserId = member.userId;
		rowErrors = { ...rowErrors, [member.userId]: '' };
		rowMessages = { ...rowMessages, [member.userId]: '' };

		try {
			const response = await fetch(
				`/api/collections/${encodeURIComponent(props.data.collectionId)}/members/${encodeURIComponent(
					member.userId
				)}/role`,
				{
					method: 'PUT',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ role })
				}
			);
			const body = await response.json();
			if (!response.ok) {
				throw new Error(body?.error ?? 'Failed to update role.');
			}
			members = members.map((entry) =>
				entry.userId === member.userId ? { ...entry, role } : entry
			);
			rowMessages = { ...rowMessages, [member.userId]: 'Updated' };
		} catch (err) {
			rowErrors = {
				...rowErrors,
				[member.userId]: err instanceof Error ? err.message : 'Failed to update role.'
			};
		} finally {
			savingUserId = null;
		}
	}
</script>

<section class="space-y-5">
	<header class="section-header flex flex-col gap-2">
		<p class="text-xs font-semibold tracking-wide text-[var(--text-subtle)] uppercase">
			Collection Admin
		</p>
		<div>
			<h1 class="text-2xl font-semibold text-[var(--text-default)]">Members</h1>
			<p class="text-sm text-[var(--text-muted)]">
				Manage collection access for people who have joined this workspace.
			</p>
		</div>
	</header>

	<div class="overflow-hidden rounded-[8px] border border-[var(--border-default)]">
		<table class="min-w-full divide-y divide-[var(--border-default)] text-sm">
			<thead
				class="bg-[var(--surface-panel-muted)] text-left text-xs text-[var(--text-subtle)] uppercase"
			>
				<tr>
					<th class="px-4 py-3 font-semibold">User</th>
					<th class="px-4 py-3 font-semibold">Role</th>
					<th class="px-4 py-3 font-semibold">Last Login</th>
					<th class="px-4 py-3 font-semibold">Status</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-[var(--border-default)] bg-[var(--surface-panel)]">
				{#each members as member (member.userId)}
					<tr>
						<td class="px-4 py-3">
							<div class="font-medium text-[var(--text-default)]">{member.displayName}</div>
							<div class="text-xs text-[var(--text-muted)]">{member.username}</div>
						</td>
						<td class="px-4 py-3">
							<label class="sr-only" for={`role-${member.userId}`}
								>Role for {member.displayName}</label
							>
							<select
								id={`role-${member.userId}`}
								class="ui-input min-w-36"
								value={member.role}
								disabled={savingUserId === member.userId}
								onchange={(event) =>
									setRole(
										member,
										(event.currentTarget as HTMLSelectElement).value as CollectionRole
									)}
							>
								{#each roleOptions as option}
									<option value={option.value} disabled={!canAssign(member, option.value)}>
										{option.label}
									</option>
								{/each}
							</select>
						</td>
						<td class="px-4 py-3 text-[var(--text-muted)]">
							{member.lastLoginAt ? new Date(member.lastLoginAt).toLocaleString() : 'Never'}
						</td>
						<td class="px-4 py-3">
							{#if savingUserId === member.userId}
								<span class="text-xs font-semibold text-[var(--text-muted)]">Saving...</span>
							{:else if rowErrors[member.userId]}
								<span class="text-xs font-semibold text-rose-300">{rowErrors[member.userId]}</span>
							{:else if rowMessages[member.userId]}
								<span class="text-xs font-semibold text-emerald-300">
									{rowMessages[member.userId]}
								</span>
							{:else}
								<span class="text-xs text-[var(--text-subtle)]">Ready</span>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>
