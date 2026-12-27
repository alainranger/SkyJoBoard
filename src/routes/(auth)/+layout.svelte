<script lang="ts">
  let { children } = $props();
</script>

<main class="min-h-screen bg-slate-100 px-4 py-8 sm:px-6 sm:py-12">
  <div class="mx-auto w-full max-w-md">
    {@render children()}
  </div>
</main>
