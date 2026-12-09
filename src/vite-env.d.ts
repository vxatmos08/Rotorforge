/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase project URL. Optional: without it the app runs with browser-only saves. */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase publishable (anon) key. Safe to ship: row level security protects the data. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
