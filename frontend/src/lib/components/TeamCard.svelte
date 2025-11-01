<script lang="ts">
	import type { Player, Role } from '$lib/types/player';
	import type { Team } from '$lib/utils/teams';
	import { coreRoles } from '$lib/utils/teams';
	import { players } from '$lib/data/players';

	export let team: Team;
	export let readOnly = false;
	export let assign: (role: Role, player: Player | null) => void;
	export let compact = false;

	const defaultOrder: Role[] = ['Top', 'Jungle', 'Middle', 'Bot', 'Support'];
	const rolesOrder: Role[] = (coreRoles?.length ? coreRoles : defaultOrder).filter((r) =>
		defaultOrder.includes(r as Role)
	) as Role[];

	function rank(p: Player | null): string {
		if (!p) return '';
		const last = (p as any).lastRank as string | undefined;
		const peak = (p as any).peakRank as string | undefined;
		if (last && last.toLowerCase().startsWith('never')) return peak ?? 'Unranked';
		return last ?? peak ?? 'Unranked';
	}

	function resolveDrop(e: DragEvent): Player | null {
		const dt = e.dataTransfer;
		if (!dt) return null;

		for (const t of ['application/x-player', 'application/json']) {
			const data = dt.getData(t);
			if (data) {
				try {
					const parsed = JSON.parse(data);
					if (parsed?.riotId) return parsed as Player;
				} catch {}
			}
		}
		const riotId = dt.getData('text/plain')?.trim();
		if (riotId) return players.find((x) => x.riotId.toLowerCase() === riotId.toLowerCase()) ?? null;
		return null;
	}

	function onDrop(role: Role, e: DragEvent) {
		if (readOnly) return;
		e.preventDefault();
		const p = resolveDrop(e);
		if (p) assign(role, p);
	}

	function onRowKeydown(role: Role, e: KeyboardEvent) {
		if (readOnly) return;
		if ((e.key === 'Backspace' || e.key === 'Delete') && team.slots[role]) {
			e.preventDefault();
			assign(role, null);
		}
	}

	const rowBase =
		'group rounded-md border border-slate-800 bg-slate-900/50 flex items-center gap-2 hover:border-slate-700 transition-colors focus:outline-none focus:border-pink-500/60';
	const rowPad = compact ? 'px-2 py-1 h-8' : 'px-3 py-2 h-11';
	const roleWidth = compact ? 'w-16' : 'w-24';
	const nameText = compact ? 'text-[12px]' : 'text-sm';
	const rankText = compact ? 'text-[11px]' : 'text-xs';
</script>

<div class="rounded-xl border border-slate-800/60 bg-slate-900/40 {compact ? 'p-2' : 'p-4'}">
	<ul class="flex flex-col gap-2">
		{#each rolesOrder as role}
			<li>
				<!-- Interactive drop target -->
				<div
					role="button"
					tabindex="0"
					aria-label="{role} slot {team.slots[role] ? `(assigned to ${(team.slots[role]?.twitchUsername || team.slots[role]?.riotId)} • ${rank(team.slots[role])})` : '(empty – drop a player)'}"
					class="{rowBase} {rowPad} w-full"
					on:dragover|preventDefault
					on:drop={(e) => onDrop(role, e)}
					on:keydown={(e) => onRowKeydown(role, e)}
				>
					<span class="{roleWidth} shrink-0 text-[10px] tracking-[0.25em] text-slate-400 uppercase">{role}</span>

					{#if team.slots[role]}
						<div class="min-w-0 flex-1 flex items-center gap-2">
							<div class="min-w-0 truncate {nameText} text-slate-100">
								{team.slots[role]?.twitchUsername || team.slots[role]?.riotId}
								<span class="ml-1 {rankText} text-slate-400">• {rank(team.slots[role])}</span>
							</div>
							<button
								type="button"
								class="ml-auto rounded border border-slate-700/70 px-1.5 leading-none text-[11px] text-slate-200 hover:border-rose-500/70 hover:text-rose-200 disabled:opacity-50"
								on:click={() => assign(role, null)}
								disabled={readOnly}
								title="Clear {role} slot"
								aria-label="Clear {role} slot"
							>
								×
							</button>
						</div>
					{:else}
						<!-- Keep hit area/height; no visible placeholder text -->
						<div class="min-w-0 flex-1 text-transparent">
							<span class="sr-only">Drop player here</span>
						</div>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
</div>
