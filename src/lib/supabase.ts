import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from "$app/env/public";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { GamePlayerSummary } from "./game";

interface GameRow {
  id: string;
  user_id: string;
  finished_at: string;
  rounds: number;
  finisher_name: string;
  doubled_player_name: string | null;
  winner_names: string[];
  players: GamePlayerSummary[];
}

interface Database {
  public: {
    Tables: {
      games: {
        Row: GameRow;
        Insert: Omit<GameRow, "id"> & { id?: string };
        Update: Partial<Omit<GameRow, "id">>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

let supabaseClient: SupabaseClient<Database> | null | undefined;

export function createSupabaseClient(): SupabaseClient<Database> | null {
  if (supabaseClient !== undefined) {
    return supabaseClient;
  }

  const url = PUBLIC_SUPABASE_URL;
  const anonKey = PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    supabaseClient = null;
    return null;
  }

  supabaseClient = createClient<Database>(url, anonKey);
  return supabaseClient;
}
