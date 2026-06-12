<script lang="ts">
	import PageHeader from '$lib/components/layout/PageHeader.svelte';

	const props = $props<{
		lastUpdated: number;
		total: number;
		title?: string;
		subtitle?: string;
	}>();

	const last = $derived(new Date(props.lastUpdated ?? Date.now()));
	const title = $derived(props.title ?? 'Matches');
	const subtitle = $derived(props.subtitle ?? 'Chronological match summaries');
	const description = $derived(`${subtitle} - ${props.total ?? 0} total - Updated ${fmt(last)}`);

	function fmt(d: Date): string {
		return `${d.toLocaleDateString()} ${d.toLocaleTimeString()}`;
	}
</script>

<PageHeader {title} {description} />
