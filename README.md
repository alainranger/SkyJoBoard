# Feuille de pointage SkyJo

Application SvelteKit pour suivre les parties de SkyJo, créer un compte et retrouver
l'historique des parties terminées.

L'authentification est disponible sur `/login`, la création de compte sur
`/register`, la réinitialisation de mot de passe sur `/forgot-password` et le
compte connecté sur `/account`.

## Développement local

```sh
npm ci
npm run prepare
npm run dev
```

Sans configuration Supabase, l'application reste utilisable en mode local et garde
l'historique des parties terminées dans le navigateur.

### Tester sur un appareil externe avec ngrok

Installez et authentifiez ngrok, puis ouvrez deux terminaux à la racine du projet.
Dans le premier, démarrez le tunnel :

```sh
ngrok http 5173
```

Dans le second, démarrez l'application avec :

```sh
npm run dev:ngrok
```

Ce script récupère l'URL HTTPS du tunnel et l'ajoute à `.env.local` pour que
Vite l'autorise. Ouvrez ensuite l'URL HTTPS affichée par ngrok sur votre
téléphone ou tablette. Gardez les deux terminaux ouverts pendant le test.

### Supabase local (authentification et historique cloud)

Docker doit être démarré. Dans un terminal :

```sh
npx supabase start
npx supabase status -o env
```

Copiez la valeur `ANON_KEY` affichée dans `.env.local` (ce fichier est ignoré par
Git) :

```env
PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
PUBLIC_SUPABASE_ANON_KEY=<valeur ANON_KEY locale>
```

La migration `supabase/migrations/20261227000000_create_game_history.sql` crée la
table de l'historique et ses politiques RLS. Pour réinitialiser la base locale et
appliquer les migrations :

```sh
npx supabase db reset
```

Si le démarrage échoue après un changement de configuration, arrêtez les services
locaux puis redémarrez-les :

```sh
npx supabase stop
npx supabase start
```

Redémarrez `npm run dev` après avoir modifié `.env.local`. Les courriels de
confirmation d'inscription en local sont consultables dans l'interface de test
des courriels à <http://127.0.0.1:54324>.

L'historique cloud est privé par utilisateur grâce à la sécurité au niveau des
lignes (RLS). Seule la clé anon publique est utilisée dans l'application ; ne
mettez jamais la clé `service_role` dans une variable `PUBLIC_`.

## Vérification

```sh
npm run check
npm run test
npm run lint
npm run build
```
