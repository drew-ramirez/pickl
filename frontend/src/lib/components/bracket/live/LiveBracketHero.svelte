<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import PageHeader from '$lib/components/layout/PageHeader.svelte';
	import ScopeDropdown, { type ScopeItem } from '$lib/components/layout/ScopeDropdown.svelte';
	import SettingsCog from '$lib/components/icons/SettingsCog.svelte';
	import TabNav from '$lib/components/system/TabNav.svelte';

	type Tab = {
		id: 'simulator' | 'live';
		label: string;
		badge?: string;
		href: string;
		disabled?: boolean;
		tooltip?: string;
	};

	export let tabs: Tab[];
	export let activeTab: Tab['id'];
	export let onSetTab: (tab: Tab['id']) => void;
	export let collectionName: string;
	export let isCollectionAdmin = false;
	export let showTournamentSelect = false;
	export let tournaments: Array<{ tournamentId: string; name: string }> = [];
	export let currentTournamentId: string | null = null;
	export let onTournamentChange: (event: Event) => void = () => {};
	export let featuredIconUrl: string | null = null;

	const dispatch = createEventDispatcher<{ configure: void }>();
	const emitConfigure = () => dispatch('configure');

	$: tournamentItems = [
		{ type: 'group', label: 'Tournament' },
		...tournaments.map(
			(t) =>
				({
					type: 'option',
					value: t.tournamentId,
					label: t.name
				}) satisfies ScopeItem
		)
	] satisfies ScopeItem[];

	function selectTournament(tournamentId: string) {
		onTournamentChange({ target: { value: tournamentId } } as unknown as Event);
	}
</script>

<PageHeader
	title={`${collectionName} Brackets`}
	description="Manage live tournament brackets and bracket setup from the collection workspace."
	{featuredIconUrl}
	featuredIconAlt="Tournament logo"
	status={isCollectionAdmin ? { label: 'Admin Mode', tone: 'success' } : null}
>
	{#snippet toolbar()}
		<div class="flex w-full flex-col gap-3 md:flex-row md:items-center md:justify-between">
			<TabNav
				items={tabs.map((tab) => ({
					label: tab.label,
					value: tab.id,
					active: activeTab === tab.id,
					disabled: tab.disabled,
					tooltip: tab.tooltip
				}))}
				on:select={({ detail }) => onSetTab(detail.item.value as Tab['id'])}
				class="flex-wrap"
			/>

			{#if showTournamentSelect && tournaments.length}
				<div class="flex flex-wrap items-center gap-2">
					<span class="text-xs font-semibold text-[var(--color-accent)]">View</span>
					<ScopeDropdown
						label="Tournament"
						items={tournamentItems}
						value={currentTournamentId ?? ''}
						on:select={({ detail }) => selectTournament(detail.value)}
					/>

					{#if isCollectionAdmin}
						<button
							type="button"
							class="ui-button ui-button--ghost h-8 px-2 text-xs"
							onclick={emitConfigure}
							aria-label="Bracket settings"
						>
							<SettingsCog class="h-3.5 w-3.5" />
							<span class="whitespace-nowrap">Settings</span>
						</button>
					{/if}
				</div>
			{/if}
		</div>
	{/snippet}
</PageHeader>
