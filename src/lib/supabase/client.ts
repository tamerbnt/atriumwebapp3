import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { createTrackedFetch } from './networkHealth';

const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as any).env : undefined;
const supabaseUrl = metaEnv?.VITE_SUPABASE_URL || '';
const supabaseAnonKey = metaEnv?.VITE_SUPABASE_ANON_KEY || '';


export const isSupabaseConfigured = (): boolean => {
  return Boolean(
    supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    supabaseAnonKey.length > 10
  );
};

export const isUuid = (id: string | null | undefined): boolean => {
  if (!id) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
};

export const toValidUuid = (
  id: string | null | undefined,
  fallbackSeed = '00000000-0000-4000-8000-000000000001'
): string => {
  if (id && isUuid(id)) return id;
  if (!id) return fallbackSeed;
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = ((hash << 5) - hash) + id.charCodeAt(i);
    hash |= 0;
  }
  const hex = Math.abs(hash).toString(16).padStart(8, '0');
  return `00000000-${hex.slice(0, 4)}-4000-8000-${hex.padEnd(12, '0').slice(0, 12)}`;
};

export type SupabaseConnectionState = 'connected' | 'connecting' | 'offline' | 'unconfigured';

let cachedClient: SupabaseClient<Database> | null = null;

export const getSupabaseClient = (): SupabaseClient<Database> | null => {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!cachedClient) {
    try {
      cachedClient = createClient<Database>(supabaseUrl, supabaseAnonKey, {
        global:
          typeof globalThis.fetch === 'function'
            ? { fetch: createTrackedFetch(globalThis.fetch.bind(globalThis)) }
            : undefined,
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: 'pkce',
        },
        realtime: {
          params: {
            eventsPerSecond: 10,
          },
        },
      });
    } catch (err) {
      console.warn('[Atrium Supabase] Failed to initialize client:', err);
      return null;
    }
  }
  return cachedClient;
};

// Export singleton instance or null
export const supabase = getSupabaseClient();
