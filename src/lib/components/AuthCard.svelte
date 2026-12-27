<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title,
    description,
    children,
  }: {
    title: string;
    description: string;
    children: Snippet;
  } = $props();
</script>

<section
  class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
>
  <header class="mb-7 text-center">
    <div
      aria-hidden="true"
      class="mx-auto mb-4 grid size-12 place-items-center rounded-xl bg-indigo-600 text-lg font-bold text-white"
    >
      S
    </div>
    <h1 class="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
    <p class="mt-2 text-sm leading-6 text-slate-600">{description}</p>
  </header>
  {@render children()}
</section>
