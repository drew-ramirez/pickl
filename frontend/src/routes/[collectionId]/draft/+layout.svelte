<script lang="ts">
	const { children } = $props();
</script>

<div class="draft-shell relative flex min-h-screen flex-col">
	<!-- sits above video, below content -->
	<div
		class="radial-bg pointer-events-none absolute inset-0 -z-20 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.08),_transparent_55%)]"
	></div>

	<!-- make this flex-1 so it pushes to the bottom -->
	<section class="mx-auto w-full max-w-[1400px] flex-1 px-6 py-10">
		{@render children?.()}
	</section>
</div>

<style>
	:global([data-video-bg='on'] .draft-shell) {
		background-color: transparent;
	}

	:global([data-video-bg='on'] .draft-shell)::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background-color: rgba(2, 6, 23, 0.28);
		backdrop-filter: blur(10px);
		pointer-events: none;
		z-index: -1;
	}

	:global([data-video-bg='off'] .draft-shell) {
		background-color: rgb(2 6 23);
	}

	:global([data-video-bg='on'] .draft-shell > .radial-bg) {
		opacity: 0.55;
		backdrop-filter: blur(8px);
	}
</style>
