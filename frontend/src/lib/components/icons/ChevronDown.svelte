<script lang="ts">
  const props = $props<{ class?: string }>();
  const className = $derived(props.class ?? 'h-3.5 w-3.5');
</script>

<svg
  class={className}
  viewBox="0 0 20 20"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d="M5 7.5 10 12.5 15 7.5" />
</svg>
