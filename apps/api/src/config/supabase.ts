import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from './env.js';

let adminClient: SupabaseClient | null = null;

export function hasServiceRoleKey(): boolean {
  const env = getEnv();
  return Boolean(
    env.SUPABASE_SERVICE_ROLE_KEY &&
      env.SUPABASE_SERVICE_ROLE_KEY !== 'YOUR_SUPABASE_SERVICE_ROLE_KEY'
  );
}

/**
 * Server-only Supabase admin client using the service role key.
 * NEVER expose this key or client to browser code.
 * Falls back to anon/publishable client if service role key is not yet configured.
 */
export function getAdminSupabase(): SupabaseClient {
  if (adminClient) return adminClient;
  const env = getEnv();
  const key = hasServiceRoleKey() ? env.SUPABASE_SERVICE_ROLE_KEY : env.SUPABASE_ANON_KEY;
  adminClient = createClient(env.SUPABASE_URL, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return adminClient;
}

/**
 * Request-scoped Supabase client using the user's JWT so PostgreSQL RLS policies apply.
 */
export function createUserSupabase(accessToken: string): SupabaseClient {
  const env = getEnv();
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
