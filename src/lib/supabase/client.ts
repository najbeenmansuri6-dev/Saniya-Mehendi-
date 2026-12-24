import { createBrowserClient } from '@supabase/ssr';

function normalizeSupabaseUrl(raw: string | undefined): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val.replace(/\/+$/, '');
  if (/^[a-z0-9]{20}$/i.test(val)) return `https://${val.toLowerCase()}.supabase.co`;
  return '';
}

const supabaseUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const supabasePublishableKey = ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) || '').trim();

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabasePublishableKey);
}

export function createClient() {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your environment.'
    );
  }

  return createBrowserClient(supabaseUrl, supabasePublishableKey);
}
