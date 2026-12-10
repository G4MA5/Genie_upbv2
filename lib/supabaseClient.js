import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.supabase_url;
const supabaseAnonKey = process.env.supabase_anon_key;
const supabaseServiceRoleKey = process.env.supabase_service_role_key;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

// Client à usage unique, sans mémoire de session : pour renouveler la session
// d'une personne sans mélanger les sessions de plusieurs personnes.
export function clientSansSession() {
  return createClient(
    process.env.supabase_url ?? process.env.SUPABASE_URL,
    process.env.supabase_anon_key ?? process.env.SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}
