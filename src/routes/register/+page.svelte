<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import AuthCard from "$lib/components/AuthCard.svelte";
  import AuthField from "$lib/components/AuthField.svelte";
  import AuthLoading from "$lib/components/AuthLoading.svelte";
  import AuthMessage from "$lib/components/AuthMessage.svelte";
  import AuthSubmitButton from "$lib/components/AuthSubmitButton.svelte";
  import { createSupabaseClient } from "$lib/supabase";
  import type { SupabaseClient } from "@supabase/supabase-js";

  let supabase = $state<SupabaseClient | null>(null);
  let email = $state("");
  let password = $state("");
  let initializing = $state(true);
  let busy = $state(false);
  let errorMessage = $state("");
  let statusMessage = $state("");

  onMount(() => {
    const client = createSupabaseClient();
    supabase = client;

    if (!client) {
      initializing = false;
      return;
    }

    let cancelled = false;
    void client.auth
      .getSession()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) throw error;
        if (data.session) void goto(resolve("/account"));
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          errorMessage = `Impossible de vérifier la session : ${getErrorMessage(error)}`;
        }
      })
      .finally(() => {
        if (!cancelled) initializing = false;
      });

    return () => {
      cancelled = true;
    };
  });

  async function submitRegistration(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;

    busy = true;
    errorMessage = "";
    statusMessage = "";
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (error) throw error;

      if (data.session) {
        await goto(resolve("/account"));
      } else {
        statusMessage =
          "Compte créé. Confirmez votre adresse courriel à partir du message reçu.";
        password = "";
      }
    } catch (error) {
      errorMessage = `Échec de la création du compte : ${getErrorMessage(error)}`;
    } finally {
      busy = false;
    }
  }

  function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "Erreur inconnue.";
  }
</script>

<svelte:head>
  <title>Créer un compte · SkyJo</title>
  <meta
    name="description"
    content="Créez un compte pour sauvegarder et retrouver vos parties SkyJo."
  />
</svelte:head>

{#if initializing}
  <AuthLoading />
{:else if !supabase}
  <AuthCard
    title="Création de compte indisponible"
    description="Supabase n’est pas configuré."
  >
    <AuthMessage
      message="Vous pouvez continuer à jouer et conserver l’historique dans ce navigateur."
    />
  </AuthCard>
{:else}
  <AuthCard
    title="Créer un compte"
    description="Sauvegardez vos parties et retrouvez-les sur vos appareils."
  >
    <form class="grid gap-4" onsubmit={submitRegistration}>
      <AuthField
        id="register-email"
        label="Adresse courriel"
        type="email"
        autocomplete="email"
        bind:value={email}
        disabled={busy}
      />
      <AuthField
        id="register-password"
        label="Mot de passe"
        type="password"
        autocomplete="new-password"
        minlength={6}
        hint="Au moins 6 caractères."
        bind:value={password}
        disabled={busy}
      />

      {#if errorMessage}
        <AuthMessage message={errorMessage} />
      {/if}
      {#if statusMessage}
        <AuthMessage tone="success" message={statusMessage} />
      {/if}

      <AuthSubmitButton
        {busy}
        label="Créer un compte"
        busyLabel="Création en cours…"
      />
    </form>

    <p class="mt-6 text-center text-sm text-slate-600">
      Vous avez déjà un compte ?
      <a
        class="inline-flex min-h-11 items-center px-1 font-semibold text-indigo-700 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
        href={resolve("/login")}
      >
        Se connecter
      </a>
    </p>
  </AuthCard>
{/if}
