import { defineEnvVars } from "@sveltejs/kit/env";

export const variables = defineEnvVars({
  PUBLIC_SUPABASE_URL: { public: true, schema: (input) => input },
  PUBLIC_SUPABASE_ANON_KEY: { public: true, schema: (input) => input },
});
