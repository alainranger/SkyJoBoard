# Copilot onboarding instructions for SkyJoBoard

Summary

- What this repo is: a Svelte/SvelteKit web app that implements a scoreboard for the SkyJo card game (UI served with Vite / SvelteKit).
- Primary languages/frameworks: Svelte (v5), Vite, TypeScript (used), Tailwind (present in dev deps). The project is private and built as a SvelteKit app with adapter-auto.

Repository facts (quick)

- Repo size: small-to-medium single-page SvelteKit app.
- Key dev dependencies (from package.json): svelte ^5.57.2, @sveltejs/kit ^3.7.0, vite ^8.4.0, typescript ^6.0.3, tailwindcss ^4.3.5, vitest, prettier, eslint, and svelte-check.
- Vitest is configured; run tests with `npm run test`.
- No GitHub Actions workflows detected at root (if a workflow is later added, follow it to replicate CI locally).

Developer / build environment assumptions

- Recommended Node version: Node 22.17+; npm compatible with the lockfile (npm 10+ recommended).
- Always run dependency installation before other steps: either `npm ci` (CI) or `npm install` (local).
- TypeScript config extends `$app/tsconfig`; `npm run check` runs `svelte-kit sync` before type checking.

Build / dev / validate (explicit sequences you should follow)

- Bootstrap (first time or CI):
  1. npm ci
  2. npm run prepare
     - This runs `svelte-kit sync` to generate SvelteKit project files.
  3. npm run check (optional step to run svelte-check/type checking)

- Development (quick):
  - `npm run dev` — starts Vite dev server.
  - `npm run dev -- --open` — opens in browser.
  - Alternate: `npm run dev:ngrok` — runs `node update-ngrok-url.js` then `vite dev`. Use only if you need an ngrok URL; ensure ngrok URL setup is valid for your environment.

- Build / Preview:
  1. npm run build — produces production build via Vite.
  2. npm run preview — locally preview the built site.
  - If build fails due to hosting requirements, the `@sveltejs/adapter-auto` may choose an adapter; pick an explicit adapter for the target environment (e.g., adapter-node, adapter-static) and re-run build.

- Linting / formatting:
  - `npm run format` — Prettier writes formatting changes.
  - `npm run lint` — Prettier check + ESLint. Always run before opening PRs.

- Type checking:
  - `npm run check` — runs `svelte-kit sync && svelte-check --tsconfig ./tsconfig.json`.
  - `npm run check` runs `svelte-kit sync` automatically; a separate prepare step is not required.

Known pitfalls & guidance to avoid CI/build failures

- Always run `npm ci` / `npm install` before any build or check.
- `npm run check` synchronizes generated SvelteKit files before type checking.
- The repo uses `adapter-auto` — in CI or production this may select a default adapter; if the target host requires a specific adapter, add/lock that adapter and verify `npm run build` locally.
- Tests are run with Vitest via `npm run test`.
- If code style/lint errors block CI, run `npm run format` and `npm run lint` locally and fix issues before PR.

Project layout and key files (priority order)

- package.json — scripts and devDependencies (scripts: dev, dev:ngrok, update:ngrok, build, preview, prepare, check, format, lint).
- README.md — basic developer commands and notes.
- vite.config.ts — Vite configuration, including SvelteKit preprocess and adapter setup.
- tsconfig.json — extends `$app/tsconfig`.
- eslint.config.js — project ESLint configuration.
- update-ngrok-url.js — script used by `dev:ngrok` and `update:ngrok`.
- src/
  - src/routes/+page.svelte — main application page (largest UI file).
  - src/routes/+layout.svelte — global layout for routes.
  - src/app.html — HTML template.
  - src/env.ts — SvelteKit environment variable definitions.
  - src/lib/index.ts — `#lib` alias entry (empty placeholder).
- static/ — static assets served by Vite/preview.

Checks run prior to check-in (recommended local replication)

- Minimal checklist to run locally before opening a PR:
  1. npm ci
  2. npm run prepare
  3. npm run build
  4. npm run preview (optional smoke test)
  5. npm run check
  6. npm run format
  7. npm run lint
  8. npm run test
- On CI, prefer using `npm ci` and replicate the same commands. If CI introduces timeouts, running `npm run build` is the most important step to ensure PRs do not break production build.

When making edits

- Small UI/HTML/CSS changes: ensure `npm run dev` and the browser preview show expected behavior.
- Type changes: run `npm run check` after `npm run prepare`.
- Always run `npm run format` and `npm run lint` before committing. Many PR rejections are due to lint or formatting failures.

Search guidance for the agent (when to search the repo)

- Trust these instructions first. Only search the repository if:
  - A required file or config is missing (for example `.svelte-kit` generated files).
  - A command here fails locally and error messages reference a specific file or config not documented above.
  - You need to find a specific component, route, or helper not listed in the Project layout above.
- Prefer inspecting:
  - package.json (scripts & deps)
  - vite.config.ts and tsconfig.json
  - src/routes for UI changes

Final notes (agent trust)

- These steps were derived from the repo's package.json and top-level config files. Follow them in order; they minimize common causes of build and CI failures (missing generated tsconfig, missing install step, formatting/linting issues).
- If any command behaves differently in your environment, re-run `npm ci` first, then search the repo for scripts or config referenced in error text.
