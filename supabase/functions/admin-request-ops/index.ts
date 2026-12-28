import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const PRIVATE_ATTACHMENTS_BUCKET = 'private-attachments';
const OFFICIAL_ADMIN_EMAIL = 'nitroxtechnologybd@gmail.com';

const ALLOWED_ADMIN_PREFIXES = [
  'guest-requests/',
  'request-deliverables/',
  'deliverables/',
  'enquiries/',
  'orders/',
  'customizations/',
  'payment-evidence/',
] as const;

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

function getUserScopedSupabaseClient(accessToken: string) {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '';
  if (!url || !anonKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_ANON_KEY.');
  }
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

function isSafePrivateStoragePath(storagePath: unknown): storagePath is string {
  if (typeof storagePath !== 'string') return false;
  const trimmed = storagePath.trim();
  if (
    !trimmed ||
    trimmed.length > 300 ||
    trimmed.startsWith('/') ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return false;
  }
  return ALLOWED_ADMIN_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
}

async function verifyAdminRequest(
  req: Request
): Promise<{ ok: boolean; status: number; error?: string; token?: string; userId?: string; email?: string }> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Unauthorized: Admin bearer token required.' };
  }

  const adminClient = getAdminSupabaseClient();
  const { data: userData, error } = await adminClient.auth.getUser(token);
  if (error || !userData?.user) {
    return { ok: false, status: 401, error: 'Unauthorized: Invalid or expired Admin session.' };
  }

  const { data: roleRow } = await adminClient
    .from('agency_admin_roles')
    .select('role, is_active')
    .eq('user_id', userData.user.id)
    .eq('is_active', true)
    .maybeSingle();

  if (!roleRow) {
    return { ok: false, status: 403, error: 'Forbidden: Active NITROX admin role required.' };
  }

  return { ok: true, status: 200, token, userId: userData.user.id, email: userData.user.email };
}

Deno.serve(async (req) => {
  const headers = { ...buildCorsHeaders(req.headers.get('origin')), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), { status: 405, headers });
  }

  try {
    const adminCheck = await verifyAdminRequest(req);
    if (!adminCheck.ok || !adminCheck.token) {
      return new Response(JSON.stringify({ ok: false, error: adminCheck.error }), {
        status: adminCheck.status,
        headers,
      });
    }

    const body = await req.json();
    const adminClient = getAdminSupabaseClient();

    if (body?.action === 'reissue_secret') {
      const requestId = String(body.request_id || body.requestId || '').trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) {
        return new Response(JSON.stringify({ ok: false, error: 'Valid request UUID is required.' }), {
          status: 400,
          headers,
        });
      }

      const userClient = getUserScopedSupabaseClient(adminCheck.token);
      const { data, error } = await userClient.rpc('admin_regenerate_tracking_secret', {
        p_request_id: requestId,
      });
      if (error || !data?.ok) {
        return new Response(JSON.stringify({ ok: false, error: error?.message || 'Unable to regenerate secret.' }), {
          status: 400,
          headers,
        });
      }
      return new Response(JSON.stringify(data), { status: 200, headers });
    }

    if (body?.action === 'signed_url') {
      const storagePath = String(body.storage_path || body.storagePath || '').trim();
      if (!isSafePrivateStoragePath(storagePath)) {
        return new Response(JSON.stringify({ ok: false, error: 'Invalid private attachment storage path.' }), {
          status: 400,
          headers,
        });
      }
      const { data, error } = await adminClient.storage
        .from(PRIVATE_ATTACHMENTS_BUCKET)
        .createSignedUrl(storagePath, 900);
      if (error || !data?.signedUrl) {
        return new Response(
          JSON.stringify({ ok: false, error: error?.message || 'Unable to generate signed download URL.' }),
          { status: 400, headers }
        );
      }
      return new Response(JSON.stringify({ ok: true, signedUrl: data.signedUrl }), { status: 200, headers });
    }

    if (body?.action === 'delete_file') {
      const fileId = String(body.file_id || body.fileId || '').trim();
      const storagePath = String(body.storage_path || body.storagePath || '').trim();
      if (storagePath && !isSafePrivateStoragePath(storagePath)) {
        return new Response(JSON.stringify({ ok: false, error: 'Invalid private attachment storage path.' }), {
          status: 400,
          headers,
        });
      }

      if (storagePath) {
        const { error: rmStorageErr } = await adminClient.storage
          .from(PRIVATE_ATTACHMENTS_BUCKET)
          .remove([storagePath]);
        if (rmStorageErr && !rmStorageErr.message?.toLowerCase().includes('not found')) {
          return new Response(
            JSON.stringify({ ok: false, error: rmStorageErr.message || 'Unable to delete file from storage.' }),
            { status: 400, headers }
          );
        }
      }

      if (fileId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(fileId)) {
        const { data: deletedFileRow, error: delErr } = await adminClient
          .from('request_files')
          .delete()
          .eq('id', fileId)
          .select('request_id, file_name')
          .maybeSingle();

        if (delErr) {
          return new Response(
            JSON.stringify({ ok: false, error: delErr.message || 'Unable to delete file record.' }),
            { status: 400, headers }
          );
        }

        if (deletedFileRow?.request_id) {
          await adminClient.from('request_audit_logs').insert({
            request_id: deletedFileRow.request_id,
            actor_type: 'admin',
            actor_id: adminCheck.userId || null,
            actor_label: adminCheck.email || 'Admin',
            action: 'file_deleted',
            details: { file_id: fileId, file_name: deletedFileRow.file_name, storage_path: storagePath || null },
          });
        }
      }

      return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
    }

    if (body?.action === 'list_notification_logs') {
      const requestId = String(body.request_id || body.requestId || '').trim();
      let q = adminClient
        .from('notification_delivery_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (requestId) {
        q = q.eq('request_id', requestId);
      }
      const { data, error } = await q;
      if (error) {
        return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 400, headers });
      }
      return new Response(JSON.stringify({ ok: true, logs: data || [] }), { status: 200, headers });
    }

    if (body?.action === 'retry_notification') {
      const logId = String(body.log_id || body.logId || '').trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(logId)) {
        return new Response(JSON.stringify({ ok: false, error: 'Valid notification log UUID is required.' }), {
          status: 400,
          headers,
        });
      }

      const { data: logRow, error: fetchErr } = await adminClient
        .from('notification_delivery_logs')
        .select('*')
        .eq('id', logId)
        .maybeSingle();
      if (fetchErr || !logRow) {
        return new Response(JSON.stringify({ ok: false, error: 'Notification log entry not found.' }), {
          status: 404,
          headers,
        });
      }
      if (logRow.status === 'Sent') {
        return new Response(JSON.stringify({ ok: true, log: logRow, message: 'Already marked Sent.' }), {
          status: 200,
          headers,
        });
      }

      const resendKey = (Deno.env.get('RESEND_API_KEY') || '').trim();
      const emailFrom = (Deno.env.get('EMAIL_FROM_ADDRESS') || '').trim();
      if (!resendKey || !emailFrom) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'RESEND_API_KEY or EMAIL_FROM_ADDRESS is not configured on Edge Function secrets.',
          }),
          { status: 503, headers }
        );
      }

      const summary = (logRow.payload_summary || {}) as Record<string, unknown>;
      const htmlBody = typeof summary.htmlBody === 'string' ? summary.htmlBody : `<p>${logRow.subject}</p>`;
      const textBody = typeof summary.textBody === 'string' ? summary.textBody : String(logRow.subject || '');

      await adminClient
        .from('notification_delivery_logs')
        .update({ status: 'Retrying', last_attempt_at: new Date().toISOString() })
        .eq('id', logRow.id);

      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [logRow.recipient_email || OFFICIAL_ADMIN_EMAIL],
          subject: logRow.subject,
          html: htmlBody,
          text: textBody,
        }),
      });
      const emailJson = await emailRes.json().catch(() => null);
      const nowIso = new Date().toISOString();
      const ok = emailRes.ok && Boolean(emailJson?.id);

      const { data: updated } = await adminClient
        .from('notification_delivery_logs')
        .update({
          status: ok ? 'Sent' : 'Failed',
          attempt_count: Number(logRow.attempt_count || 0) + 1,
          provider_message_id: ok ? String(emailJson.id) : null,
          last_error: ok ? null : emailJson?.message || `Email provider HTTP ${emailRes.status}`,
          last_attempt_at: nowIso,
          sent_at: ok ? nowIso : null,
        })
        .eq('id', logRow.id)
        .select('*')
        .maybeSingle();

      return new Response(
        JSON.stringify({
          ok,
          log: updated || logRow,
          error: ok ? undefined : emailJson?.message || `Email provider HTTP ${emailRes.status}`,
        }),
        { status: ok ? 200 : 502, headers }
      );
    }

    return new Response(JSON.stringify({ ok: false, error: 'Unsupported admin operation.' }), {
      status: 400,
      headers,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Admin operation error' }),
      { status: 500, headers }
    );
  }
});
