import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfigStatus {
  configured: boolean;
  hasUrl: boolean;
  hasKey: boolean;
  urlValid: boolean;
  urlValue: string;
}

const envObj = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const rawUrl = (envObj?.VITE_SUPABASE_URL)?.trim() ?? '';
const rawKey =
  (envObj?.VITE_SUPABASE_PUBLISHABLE_KEY || envObj?.VITE_SUPABASE_ANON_KEY)?.trim() ?? '';

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  const hasUrl = rawUrl.length > 0;
  const hasKey = rawKey.length > 0;
  const urlValid = isValidHttpUrl(rawUrl);
  return {
    configured: hasUrl && hasKey && urlValid,
    hasUrl,
    hasKey,
    urlValid,
    urlValue: rawUrl,
  };
}

export const supabaseConfig = getSupabaseConfigStatus();
export const supabaseAnonKey = rawKey;
export const isSupabaseConfigured = supabaseConfig.configured;

export const supabase: SupabaseClient | null = supabaseConfig.configured
  ? createClient(rawUrl, rawKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
