<script lang="ts">
  const { children } = $props();
</script>

<section class="space-y-6">
  {@render children?.()}
</section>
