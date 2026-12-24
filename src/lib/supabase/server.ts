import {
  createServerClient,
  parseCookieHeader,
  serializeCookieHeader,
  type CookieOptions,
} from '@supabase/ssr';
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import type { NextFunction, Request, Response } from 'express';

export const GALLERY_STORAGE_BUCKET = 'Mehendi art';

function normalizeSupabaseUrl(raw: string | undefined): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val.replace(/\/+$/, '');
  if (/^[a-z0-9]{20}$/i.test(val)) return `https://${val.toLowerCase()}.supabase.co`;
  return '';
}

function getServerSupabaseConfig(): { url: string; key: string } | null {
  const url = normalizeSupabaseUrl(
    process.env['SUPABASE_URL'] ||
      process.env['NEXT_PUBLIC_SUPABASE_URL'] ||
      process.env['VITE_SUPABASE_URL']
  );
  const key = (
    process.env['SUPABASE_PUBLISHABLE_KEY'] ||
    process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'] ||
    process.env['VITE_SUPABASE_PUBLISHABLE_KEY'] ||
    ''
  ).trim();

  if (!url || !key) return null;
  return { url, key };
}

function getServiceRoleKey(): string {
  return (process.env['SUPABASE_SERVICE_ROLE_KEY'] || '').trim();
}

export function isServerSupabaseConfigured(): boolean {
  return getServerSupabaseConfig() !== null;
}

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(getServerSupabaseConfig()?.url && getServiceRoleKey());
}

/**
 * Creates a per-request Supabase SSR client for Express.
 * Uses ONLY `getAll` and `setAll` cookie handlers and forwards any
 * cache-control headers emitted by `@supabase/ssr` to the HTTP response.
 */
export function createClient(req: Request, res: Response) {
  const config = getServerSupabaseConfig();
  if (!config) {
    throw new Error(
      'Supabase server client is not configured. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in your environment.'
    );
  }

  return createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return parseCookieHeader(req.headers.cookie ?? '').map((cookie) => ({
          name: cookie.name,
          value: cookie.value ?? '',
        }));
      },
      setAll(
        cookiesToSet: { name: string; value: string; options: CookieOptions }[],
        headers: Record<string, string>
      ) {
        if (res.headersSent) return;

        cookiesToSet.forEach(({ name, value, options }) => {
          res.append('Set-Cookie', serializeCookieHeader(name, value, options));
        });

        Object.entries(headers).forEach(([key, value]) => {
          res.setHeader(key, value);
        });
      },
    },
  });
}

let cachedServiceClient: SupabaseClient | null = null;
let cachedServiceSignature = '';

/**
 * Server-only Supabase client authenticated with `SUPABASE_SERVICE_ROLE_KEY`.
 * Never import or expose this client to browser code.
 */
export function createAdminClient(): SupabaseClient {
  const config = getServerSupabaseConfig();
  const serviceKey = getServiceRoleKey();
  if (!config?.url || !serviceKey) {
    throw new Error(
      'Supabase admin client is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your environment.'
    );
  }

  const sig = `${config.url}:${serviceKey.slice(-8)}`;
  if (!cachedServiceClient || cachedServiceSignature !== sig) {
    cachedServiceClient = createSupabaseClient(config.url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedServiceSignature = sig;
  }

  return cachedServiceClient;
}

function shouldRefreshSession(req: Request): boolean {
  const path = req.path || '';
  if (
    path.startsWith('/uploads/') ||
    path.startsWith('/src/') ||
    path.startsWith('/assets/') ||
    path.startsWith('/node_modules/') ||
    path.startsWith('/@') ||
    path === '/favicon.ico'
  ) {
    return false;
  }

  const rawCookie = req.headers.cookie ?? '';
  return rawCookie.includes('sb-');
}

/**
 * Express equivalent of Next.js `proxy.ts`.
 * Refreshes expiring Supabase Auth session tokens via `getUser()` and persists
 * updated cookies through `setAll`, while leaving public storefront routes open.
 */
export async function supabaseSessionMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!isServerSupabaseConfigured() || !shouldRefreshSession(req)) {
    next();
    return;
  }

  try {
    const supabase = createClient(req, res);
    await supabase.auth.getUser();
  } catch {
    // Do not block public storefront requests if Supabase is temporarily unreachable.
  }

  next();
}
