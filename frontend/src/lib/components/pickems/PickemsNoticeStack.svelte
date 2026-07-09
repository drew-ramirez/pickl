<script lang="ts">
	const props = $props<{
		showLockedNotice: boolean;
		lockedAtLabel: string | null;
		showSignInNotice: boolean;
	}>();

	const showLockedNotice = $derived(props.showLockedNotice);
	const lockedAtLabel = $derived(props.lockedAtLabel);
	const showSignInNotice = $derived(props.showSignInNotice);
</script>

{#if showLockedNotice}
	<div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-6 py-4 text-sm text-rose-200">
		Pick'Em submissions are locked
		{#if lockedAtLabel}
			<span> as of {lockedAtLabel}</span>
		{/if}
		.
	</div>
{/if}

{#if showSignInNotice}
	<div
		class="rounded-xl border border-slate-900/70 bg-amber-500/10 px-6 py-4 text-sm text-amber-200"
	>
		Sign in to participate in Pick'ems and submit your predictions!
	</div>
{/if}
