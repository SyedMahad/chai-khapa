/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WEB_PUSH_PUBLIC_KEY?: string
  readonly VITE_PUBLIC_APP_URL?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
}
