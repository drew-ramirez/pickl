<script lang="ts">
	import type { Snippet } from 'svelte';

	const props = $props<{
		children?: Snippet;
		header?: Snippet;
		contentClass?: string;
		fullBleed?: boolean;
	}>();

	const children = $derived(props.children);
	const header = $derived(props.header);
	const contentClass = $derived(props.contentClass ?? 'space-y-8');
	const fullBleed = $derived(props.fullBleed ?? false);
	const bodyClass = $derived(header ? `mt-6 ${contentClass}` : contentClass);
</script>

<div class="collection-workspace">
	<section class={fullBleed ? 'w-full px-0 py-0' : 'collection-workspace__inner'}>
		{#if header}
			{@render header()}
		{/if}

		<div class={bodyClass}>
			{@render children?.()}
		</div>
	</section>
</div>
