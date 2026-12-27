# Standards UI/UX Svelte + Tailwind (obligatoires)

## 1. Discipline Tailwind & Design System

- Utiliser **uniquement** l'échelle d'espacement et les couleurs du thème Tailwind du projet (pas de valeurs arbitraires comme `p-[13px]`, `text-[#3a3a3a]`, ou `rounded-[7px]` sauf justification explicite).
- Rester cohérent sur les rayons (`rounded-md` / `rounded-lg`), les ombres (`shadow-sm` / `shadow`) et les largeurs maximales de contenu (`max-w-7xl mx-auto` ou le conteneur déjà présent dans `+layout.svelte`).
- Si une combinaison de classes Tailwind se répète pour un élément d'interface (bouton, champ, badge, carte), **réutiliser ou extraire un composant** dans `src/lib/components/` plutôt que de dupliquer des chaînes de classes.
- Ne pas ajouter de bloc `<style>` pour recréer ce que Tailwind gère déjà.

## 2. États d'interface obligatoires

- Tout bouton d'action asynchrone doit gérer `disabled`, l'état de chargement (`aria-busy="true"` + indicateur visuel + texte explicite, ex. « Enregistrement… »).
- Toute liste ou vue de données doit prévoir un état **vide** (message clair + action pour créer/réinitialiser) et un état **erreur** lisible (`role="alert"` ou `aria-live="polite"`), jamais uniquement signalé par du rouge.
- Utiliser les modificateurs Tailwind pour chaque interaction : `hover:`, `focus-visible:outline-none focus-visible:ring-2`, `active:`, `disabled:opacity-50 disabled:cursor-not-allowed`.

## 3. Hiérarchie, Formulaires & Accessibilité

- Un seul `<h1>` par page, suivi d'une hiérarchie logique (`h2`, `h3`).
- Tous les champs de formulaire doivent avoir un `<label for="...">` visible et lié par `id` (ne jamais utiliser `placeholder` comme substitut au label).
- Cibles interactives confortables (`min-h-11` / `py-2.5` sur mobile quand applicable) et espacement d'au moins `gap-2` entre deux boutons adjacents.
- Aucune `<div>` ou `<span>` cliquable : utiliser `<button type="button">` ou `<a href="...">`.
- Corriger systématiquement les warnings a11y de Svelte au lieu d'ajouter `<!-- svelte-ignore ... -->`.

## 4. Responsive & Mise en page

- Approche **mobile-first** : concevoir la mise en page par défaut pour petit écran, puis enrichir avec `sm:`, `md:`, `lg:`.
- Aucun débordement horizontal sur mobile (utiliser `overflow-x-auto` uniquement sur les tableaux larges).
- Prévoir `min-w-0` sur les enfants flex/grid contenant du texte long ou `truncate`.

## 5. Authentification & Formulaires multi-étapes

- **Une intention = une route** : ne jamais combiner connexion, inscription et mot de passe oublié sur la même vue ou dans le même composant monolithique.
- Utiliser des routes SvelteKit distinctes :
  - `/login` : uniquement la connexion (+ lien discret en bas vers `/register` et `/forgot-password`).
  - `/register` : uniquement la création de compte (+ lien discret en bas vers `/login`).
  - `/forgot-password` : uniquement la réinitialisation.
- Partager la **coquille visuelle** (ex. `AuthLayout.svelte` ou un `+layout.svelte` dans un route group `(auth)/`) et les champs atomiques réutilisables, mais garder un seul formulaire actif par page.
- Limiter le formulaire d'inscription aux champs strictement essentiels (ex. courriel + mot de passe).
- Utiliser les attributs HTML natifs d'autocomplétion : `autocomplete="email"`, `autocomplete="current-password"` (connexion) et `autocomplete="new-password"` (inscription).
