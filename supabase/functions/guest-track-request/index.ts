import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const PRIVATE_ATTACHMENTS_BUCKET = 'private-attachments';
const ipRateWindow = new Map<string, number[]>();

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const allowedOrigin =
    origin && (origin.startsWith('https://') || origin.startsWith('http://localhost'))
      ? origin
      : '*';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'X-Content-Type-Options': 'nosniff',
  };
}

function getAdminSupabaseClient() {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function cleanText(value: unknown, maxLen = 4000): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function extractClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const first = forwarded.split(',')[0]?.trim();
  return first || req.headers.get('x-real-ip')?.trim() || 'unknown';
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function checkMemoryRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (ipRateWindow.size > 2000) {
    for (const [k, list] of ipRateWindow.entries()) {
      const valid = list.filter((ts) => now - ts < windowMs);
      if (valid.length === 0) ipRateWindow.delete(k);
      else ipRateWindow.set(k, valid);
    }
  }
  const prev = (ipRateWindow.get(key) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxRequests) {
    ipRateWindow.set(key, prev);
    return false;
  }
  prev.push(now);
  ipRateWindow.set(key, prev);
  return true;
}

Deno.serve(async (req) => {
  const headers = { ...buildCorsHeaders(req.headers.get('origin')), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), { status: 405, headers });
  }

  try {
    const ipHash = await sha256Hex(extractClientIp(req));
    if (!checkMemoryRateLimit(`guest_track:${ipHash}`, 25, 5 * 60 * 1000)) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Too many tracking requests. Please wait a few minutes.' }),
        { status: 429, headers }
      );
    }

    const body = await req.json();
    const referenceCode = cleanText(body.reference_code || body.referenceCode, 40).toUpperCase();
    const trackingSecret = cleanText(body.tracking_secret || body.trackingSecret, 120);
    const action = cleanText(body.action || 'lookup', 40);

    if (!/^NTR-(ORD|BKG|CUS)-[A-Z0-9]{6,10}$/.test(referenceCode) || trackingSecret.length < 12) {
      return new Response(
        JSON.stringify({
          ok: false,
          matched: false,
          error: 'No matching request was found for those credentials. Verify both Reference Code and Tracking Secret.',
        }),
        { status: 404, headers }
      );
    }

    const adminClient = getAdminSupabaseClient();

    if (action === 'quotation_decision') {
      const decision = cleanText(body.decision, 40);
      const notes = cleanText(body.notes, 1500);
      if (decision !== 'Accepted' && decision !== 'Revision Requested') {
        return new Response(JSON.stringify({ ok: false, error: 'Invalid quotation decision.' }), {
          status: 400,
          headers,
        });
      }
      const { data, error } = await adminClient.rpc('guest_respond_to_quotation', {
        p_reference_code: referenceCode,
        p_tracking_secret: trackingSecret,
        p_decision: decision,
        p_notes: notes || null,
      });
      if (error || !data?.ok) {
        return new Response(
          JSON.stringify({ ok: false, error: data?.error || error?.message || 'Verification failed.' }),
          { status: 403, headers }
        );
      }
      return new Response(JSON.stringify(data), { status: 200, headers });
    }

    const { data, error } = await adminClient.rpc('guest_lookup_request_status', {
      p_reference_code: referenceCode,
      p_tracking_secret: trackingSecret,
    });

    if (error || !data?.matched || !data?.request) {
      return new Response(
        JSON.stringify({
          ok: false,
          matched: false,
          error: 'No matching request was found for those credentials. Verify both Reference Code and Tracking Secret.',
        }),
        { status: 404, headers }
      );
    }

    // Mint short-lived signed URLs strictly for published client deliverables and strip raw storage_path
    const requestPayload = data.request;
    if (Array.isArray(requestPayload?.deliverables) && requestPayload.deliverables.length > 0) {
      for (const file of requestPayload.deliverables) {
        if (typeof file?.storage_path === 'string' && file.storage_path.trim()) {
          const path = file.storage_path.trim();
          if (!path.includes('..') && !path.startsWith('/')) {
            const { data: signed } = await adminClient.storage
              .from(PRIVATE_ATTACHMENTS_BUCKET)
              .createSignedUrl(path, 3600);
            file.signed_url = signed?.signedUrl || null;
          } else {
            file.signed_url = null;
          }
          delete file.storage_path;
        }
      }
    }

    return new Response(JSON.stringify({ ok: true, matched: true, request: requestPayload }), {
      status: 200,
      headers,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Lookup error' }),
      { status: 400, headers }
    );
  }
});
