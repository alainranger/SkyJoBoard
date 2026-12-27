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
  let newPassword = $state("");
  let recoveryMode = $state(false);
  let initializing = $state(true);
  let busy = $state(false);
  let errorMessage = $state("");
  let statusMessage = $state("");

  onMount(() => {
    const client = createSupabaseClient();
    supabase = client;

    if (!client) {
      initializing = false;
      errorMessage = "Supabase n’est pas configuré.";
      return;
    }

    const recoveryRequested =
      new URLSearchParams(window.location.search).get("update") === "1";
    let cancelled = false;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") recoveryMode = true;
    });

    void client.auth
      .getSession()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) throw error;

        if (recoveryRequested) {
          if (data.session) {
            recoveryMode = true;
          } else {
            errorMessage =
              "Le lien de réinitialisation est invalide ou expiré. Demandez-en un nouveau.";
          }
        } else if (data.session) {
          void goto(resolve("/account"));
        }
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
      subscription.unsubscribe();
    };
  });

  async function submitRecovery(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;

    busy = true;
    errorMessage = "";
    statusMessage = "";
    try {
      const redirectTo = new URL(
        `${resolve("/forgot-password")}?update=1`,
        window.location.origin,
      ).toString();
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo },
      );
      if (error) throw error;

      email = "";
      statusMessage =
        "Si cette adresse correspond à un compte, un lien de réinitialisation vous sera envoyé.";
    } catch (error) {
      errorMessage = `Échec de l'envoi du lien : ${getErrorMessage(error)}`;
    } finally {
      busy = false;
    }
  }

  async function submitNewPassword(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;

    busy = true;
    errorMessage = "";
    statusMessage = "";
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) throw error;

      await goto(resolve("/account"));
    } catch (error) {
      errorMessage = `Échec de la mise à jour du mot de passe : ${getErrorMessage(error)}`;
    } finally {
      busy = false;
    }
  }

  function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "Erreur inconnue.";
  }
</script>

<svelte:head>
  <title>Réinitialiser le mot de passe · SkyJo</title>
  <meta
    name="description"
    content="Réinitialisez le mot de passe de votre compte SkyJo."
  />
</svelte:head>

{#if initializing}
  <AuthLoading />
{:else if errorMessage && !supabase}
  <AuthCard
    title="Réinitialisation indisponible"
    description="Supabase n’est pas configuré."
  >
    <AuthMessage message={errorMessage} />
  </AuthCard>
{:else if supabase}
  <AuthCard
    title={recoveryMode
      ? "Choisir un nouveau mot de passe"
      : "Mot de passe oublié ?"}
    description={recoveryMode
      ? "Choisissez un nouveau mot de passe pour votre compte."
      : "Nous vous enverrons un lien pour réinitialiser votre mot de passe."}
  >
    {#if recoveryMode}
      <form class="grid gap-4" onsubmit={submitNewPassword}>
        <AuthField
          id="recovery-password"
          label="Nouveau mot de passe"
          type="password"
          autocomplete="new-password"
          minlength={6}
          hint="Au moins 6 caractères."
          bind:value={newPassword}
          disabled={busy}
        />

        {#if errorMessage}
          <AuthMessage message={errorMessage} />
        {/if}

        <AuthSubmitButton
          {busy}
          label="Mettre à jour le mot de passe"
          busyLabel="Mise à jour en cours…"
        />
      </form>
    {:else}
      <form class="grid gap-4" onsubmit={submitRecovery}>
        <AuthField
          id="recovery-email"
          label="Adresse courriel"
          type="email"
          autocomplete="email"
          bind:value={email}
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
          label="Envoyer le lien"
          busyLabel="Envoi en cours…"
        />
      </form>
    {/if}

    <p class="mt-6 text-center text-sm text-slate-600">
      <a
        class="inline-flex min-h-11 items-center px-1 font-semibold text-indigo-700 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
        href={resolve("/login")}
      >
        Retour à la connexion
      </a>
    </p>
  </AuthCard>
{/if}
