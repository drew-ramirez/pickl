<!-- src/lib/components/TeamCard.svelte -->
<script lang="ts">
	import type { Player, Role } from '$lib/types/player';
	import type { Team } from '$lib/utils/teams';
	import { coreRoles } from '$lib/utils/teams';
	import { players } from '$lib/data/players';

	export let team: Team;
	export let readOnly = false;
	export let assign: (role: Role, player: Player | null) => void;
	export let compact = true;
	export let shell = true;

	const orderDefault: Role[] = ['Top', 'Jungle', 'Middle', 'Bot', 'Support'];
	const rolesOrder: Role[] = (coreRoles?.length ? coreRoles : orderDefault).filter((r) =>
		orderDefault.includes(r as Role)
	) as Role[];

	function rankOf(p: Player | null | undefined): string {
		if (!p) return '';
		const last = (p as any).lastRank as string | undefined;
		const peak = (p as any).peakRank as string | undefined;
		if (last && last.toLowerCase().startsWith('never')) return peak ?? 'Unranked';
		return last ?? peak ?? 'Unranked';
	}

	function rowClassesByRank(rank?: string | null) {
		const r = (rank ?? '').toLowerCase();
		if (r.includes('challenger'))
			return 'border-[rgba(19,165,255,0.34)] bg-[rgba(19,165,255,0.055)]';
		if (r.includes('grandmaster')) return 'border-[rgba(255,0,72,0.34)] bg-[rgba(255,0,72,0.055)]';
		if (r.includes('master')) return 'border-[rgba(156,106,255,0.38)] bg-[rgba(156,106,255,0.07)]';
		if (r.includes('diamond')) return 'border-sky-400/35 bg-sky-400/5';
		if (r.includes('emerald')) return 'border-emerald-400/35 bg-emerald-400/5';
		if (r.includes('platinum')) return 'border-teal-400/35 bg-teal-400/5';
		if (r.includes('gold')) return 'border-[rgba(255,224,146,0.34)] bg-[rgba(255,224,146,0.055)]';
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

	const emptyRow =
		'group grid w-full grid-cols-[3.25rem_minmax(0,1fr)] items-center rounded-[5px] border border-dashed border-[rgba(205,211,248,0.16)] bg-black/20 transition-colors hover:border-[var(--color-accent)] hover:bg-[rgba(156,106,255,0.07)] focus:outline-none';
	const emptyPad = compact ? 'h-8 px-2' : 'h-10 px-3';
	const roleText = 'text-[10px] font-semibold text-[var(--text-subtle)]';

	const filledRowBase =
		'group grid w-full grid-cols-[3.25rem_minmax(0,1fr)_1.5rem] items-center rounded-[5px] border transition-colors hover:border-[rgba(156,106,255,0.42)] focus:outline-none focus:border-[var(--color-accent)]';
	const filledPad = compact ? 'h-8 px-2' : 'h-10 px-3';
	const nameText = compact ? 'text-[13px] leading-none' : 'text-sm leading-none';
</script>

<div class={shell ? `surface-card ${compact ? 'p-2' : 'p-4'}` : ''}>
	<ul class="flex flex-col gap-2">
		{#each rolesOrder as role}
			<li>
				{#if team.slots[role]}
					<div
						role="button"
						tabindex="0"
						class="{filledRowBase} {filledPad} {rowClassesByRank(rankOf(team.slots[role]))}"
						aria-label="{role} slot assigned"
						ondragover={(e) => e.preventDefault()}
						ondrop={(e) => onDrop(role, e)}
						onkeydown={(e) => onRowKeydown(role, e)}
					>
						<span class="shrink-0 {roleText}">{role}</span>
						<div class="min-w-0 truncate {nameText} font-semibold text-white">
							{team.slots[role]?.twitchUsername || team.slots[role]?.riotId}
						</div>

						<button
							type="button"
							class="inline-flex h-5 w-5 items-center justify-center rounded border border-black/50 bg-black/50 text-[11px] leading-none text-white/50 hover:border-[var(--status-danger-border)] hover:text-[var(--status-danger-text)] disabled:opacity-50"
							onclick={() => assign(role, null)}
							disabled={readOnly}
							aria-label="Clear {role} slot"
							title="Clear"
						>
							x
						</button>
					</div>
				{:else}
					<div
						role="button"
						tabindex="0"
						class="{emptyRow} {emptyPad}"
						aria-label="{role} slot empty"
						ondragover={(e) => e.preventDefault()}
						ondrop={(e) => onDrop(role, e)}
						onkeydown={(e) => onRowKeydown(role, e)}
					>
						<span class="shrink-0 {roleText}">{role}</span>
						<span class="min-w-0 truncate text-[12px] font-medium text-white/32">Drop player</span>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
</div>
