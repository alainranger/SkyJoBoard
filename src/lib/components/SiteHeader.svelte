<script lang="ts">
  import { onMount } from "svelte";
  import { resolve } from "$app/paths";
  import type { User } from "@supabase/supabase-js";
  import { createSupabaseClient } from "#lib/supabase.ts";

  let currentUser = $state<User | null>(null);

  onMount(() => {
    const client = createSupabaseClient();
    if (!client) return;

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user ?? null;
    });

    return () => subscription.unsubscribe();
  });
</script>

<header class="border-b border-slate-200 bg-white">
  <nav
    aria-label="Navigation principale"
    class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6"
  >
    <a
      class="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-lg font-bold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
      href={resolve("/")}
      aria-label="SkyJo, retourner au tableau"
    >
      <span
        aria-hidden="true"
        class="grid size-8 place-items-center rounded-lg bg-indigo-600 text-sm text-white"
      >
        S
      </span>
      SkyJo
    </a>

    <div class="flex min-w-0 flex-wrap items-center justify-end gap-2">
      <a
        class="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        href={resolve("/")}
      >
        Tableau
      </a>
      <a
        class="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 active:scale-95"
        href={resolve(currentUser ? "/account" : "/login")}
      >
        <svg
          aria-hidden="true"
          class="size-5 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <circle cx="12" cy="8" r="3.5"></circle>
          <path d="M5 20a7 7 0 0 1 14 0"></path>
        </svg>
        {currentUser ? "Mon compte" : "Se connecter"}
      </a>
    </div>
  </nav>
</header>
