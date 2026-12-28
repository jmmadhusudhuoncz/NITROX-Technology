-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 033
-- OFFICIAL ADMIN GMAIL NOTIFICATION LOGS, DUPLICATE PREVENTION & CLIENT COUNTRY
--
-- Goals:
--   1. Add optional `client_country` column to `public.client_requests` and
--      optional `country` column to `public.contact_enquiries` without altering
--      any existing columns or breaking prior migrations.
--   2. Create `public.notification_delivery_logs` with strict NITROX Admin RLS
--      (`public.is_nitrox_admin()`) and unique `dedupe_key` to prevent duplicate
--      notification dispatch and support Pending / Sent / Failed / Retrying status.
--   3. Update `public.guest_submit_client_request(JSONB)` preserving every
--      Migration 032 safeguard while persisting optional `client_country`.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ADDITIVE OPTIONAL COUNTRY COLUMNS (PRESERVES ALL EXISTING SCHEMA/DATA)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'client_requests'
  ) THEN
    ALTER TABLE public.client_requests
      ADD COLUMN IF NOT EXISTS client_country TEXT;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'contact_enquiries'
  ) THEN
    ALTER TABLE public.contact_enquiries
      ADD COLUMN IF NOT EXISTS country TEXT;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. DURABLE NOTIFICATION DELIVERY LOGS & RETRY QUEUE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_delivery_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('service_order', 'specialist_booking', 'custom_project', 'contact_enquiry')
  ),
  request_id UUID REFERENCES public.client_requests(id) ON DELETE SET NULL,
  enquiry_id UUID REFERENCES public.contact_enquiries(id) ON DELETE SET NULL,
  reference_code TEXT,
  recipient_email TEXT NOT NULL DEFAULT 'nitroxtechnologybd@gmail.com',
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (
    status IN ('Pending', 'Sent', 'Failed', 'Retrying')
  ),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  provider TEXT NOT NULL DEFAULT 'resend',
  provider_message_id TEXT,
  last_error TEXT,
  payload_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_attempt_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_notification_delivery_logs_status_created
  ON public.notification_delivery_logs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notification_delivery_logs_request_id
  ON public.notification_delivery_logs (request_id)
  WHERE request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notification_delivery_logs_ref_code
  ON public.notification_delivery_logs (reference_code)
  WHERE reference_code IS NOT NULL;

CREATE OR REPLACE FUNCTION public.set_notification_log_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notification_delivery_logs_updated_at ON public.notification_delivery_logs;
CREATE TRIGGER trg_notification_delivery_logs_updated_at
  BEFORE UPDATE ON public.notification_delivery_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_notification_log_updated_at();

ALTER TABLE public.notification_delivery_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nitrox_admin_read_notification_logs" ON public.notification_delivery_logs;
CREATE POLICY "nitrox_admin_read_notification_logs"
  ON public.notification_delivery_logs FOR SELECT
  TO authenticated
  USING (public.is_nitrox_admin());

DROP POLICY IF EXISTS "nitrox_admin_update_notification_logs" ON public.notification_delivery_logs;
CREATE POLICY "nitrox_admin_update_notification_logs"
  ON public.notification_delivery_logs FOR UPDATE
  TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- -----------------------------------------------------------------------------
-- 3. BACKWARDS-COMPATIBLE `guest_submit_client_request` WITH `client_country`
--    Preserves all Migration 032 atomic attachment validation & tracking secret
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guest_submit_client_request(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage, extensions
AS $$
DECLARE
  v_req_type TEXT := coalesce(nullif(trim(p_payload->>'request_type'), ''), 'service_order');
  v_prefix TEXT;
  v_alphabet TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_ref_code TEXT;
  v_secret_raw TEXT := '';
  v_salt_hex TEXT;
  v_secret_hash TEXT;
  v_bytes BYTEA;
  v_idx INTEGER;
  v_attempts INTEGER := 0;
  v_request_id UUID;
  v_full_name TEXT := left(trim(coalesce(p_payload->>'client_name', '')), 120);
  v_email TEXT := lower(left(trim(coalesce(p_payload->>'client_email', '')), 180));
  v_phone TEXT := left(trim(coalesce(p_payload->>'client_phone', '')), 40);
  v_whatsapp TEXT := left(trim(coalesce(p_payload->>'client_whatsapp', v_phone)), 40);
  v_country TEXT := nullif(left(trim(coalesce(p_payload->>'client_country', p_payload->>'country', '')), 100), '');
  v_desc TEXT := left(trim(coalesce(p_payload->>'project_description', '')), 5000);
  v_pref TEXT := coalesce(nullif(trim(p_payload->>'contact_preference'), ''), 'Email');
  v_fingerprint TEXT := left(trim(coalesce(p_payload->>'submission_fingerprint', '')), 300);
  v_attachments JSONB := coalesce(p_payload->'attachments', '[]'::jsonb);
  v_att JSONB;
  v_att_path TEXT;
  v_att_name TEXT;
  v_att_mime TEXT;
  v_att_size BIGINT;
  v_attached_count INTEGER := 0;
  v_allowed_mimes TEXT[] := ARRAY[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/x-zip-compressed'
  ];
BEGIN
  IF v_req_type NOT IN ('service_order', 'specialist_booking', 'custom_project') THEN
    RAISE EXCEPTION 'Invalid request type.';
  END IF;
  IF length(v_full_name) < 2 OR v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' OR length(v_phone) < 7 OR length(v_desc) < 15 THEN
    RAISE EXCEPTION 'Required contact or project description fields are invalid.';
  END IF;
  IF v_pref NOT IN ('Email', 'WhatsApp', 'Phone Call') THEN
    v_pref := 'Email';
  END IF;

  -- Duplicate submission guard within 2 minutes
  IF v_fingerprint <> '' AND EXISTS (
    SELECT 1 FROM public.client_requests
    WHERE submission_fingerprint = v_fingerprint
      AND created_at > timezone('utc', now()) - interval '2 minutes'
  ) THEN
    RAISE EXCEPTION 'A duplicate submission was just received. Please check your confirmation screen or wait a moment before resubmitting.';
  END IF;

  v_prefix := CASE v_req_type
    WHEN 'specialist_booking' THEN 'NTR-BKG-'
    WHEN 'custom_project' THEN 'NTR-CUS-'
    ELSE 'NTR-ORD-'
  END;

  -- Generate collision-safe reference code
  LOOP
    v_attempts := v_attempts + 1;
    v_bytes := extensions.gen_random_bytes(8);
    v_ref_code := v_prefix;
    FOR v_idx IN 0..5 LOOP
      v_ref_code := v_ref_code || substr(v_alphabet, (get_byte(v_bytes, v_idx) % 32) + 1, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.client_requests WHERE reference_code = v_ref_code);
    IF v_attempts >= 12 THEN
      RAISE EXCEPTION 'Unable to allocate unique reference code. Please retry.';
    END IF;
  END LOOP;

  -- Generate high-entropy one-time tracking secret
  v_bytes := extensions.gen_random_bytes(18);
  v_secret_raw := 'ntx_';
  FOR v_idx IN 0..17 LOOP
    v_secret_raw := v_secret_raw || substr(v_alphabet, (get_byte(v_bytes, v_idx) % 32) + 1, 1);
  END LOOP;

  v_salt_hex := encode(extensions.gen_random_bytes(16), 'hex');
  v_secret_hash := encode(extensions.digest(v_salt_hex || ':' || v_secret_raw, 'sha256'), 'hex');

  INSERT INTO public.client_requests (
    reference_code,
    request_type,
    client_name,
    client_email,
    client_phone,
    client_whatsapp,
    client_country,
    company_name,
    contact_preference,
    service_id,
    service_category,
    specialist_id,
    specialist_name,
    project_id,
    project_title,
    project_description,
    budget_range,
    preferred_deadline,
    preferred_time_slot,
    consultation_type,
    required_features,
    reference_links,
    additional_instructions,
    submission_fingerprint,
    source_page,
    priority
  ) VALUES (
    v_ref_code,
    v_req_type,
    v_full_name,
    v_email,
    v_phone,
    v_whatsapp,
    v_country,
    nullif(trim(p_payload->>'company_name'), ''),
    v_pref,
    NULLIF(p_payload->>'service_id', '')::UUID,
    nullif(trim(p_payload->>'service_category'), ''),
    NULLIF(p_payload->>'specialist_id', '')::UUID,
    nullif(trim(p_payload->>'specialist_name'), ''),
    NULLIF(p_payload->>'project_id', '')::UUID,
    nullif(trim(p_payload->>'project_title'), ''),
    v_desc,
    nullif(trim(p_payload->>'budget_range'), ''),
    nullif(trim(p_payload->>'preferred_deadline'), ''),
    nullif(trim(p_payload->>'preferred_time_slot'), ''),
    nullif(trim(p_payload->>'consultation_type'), ''),
    coalesce(p_payload->'required_features', '[]'::jsonb),
    coalesce(p_payload->'reference_links', '[]'::jsonb),
    nullif(trim(p_payload->>'additional_instructions'), ''),
    nullif(v_fingerprint, ''),
    coalesce(nullif(trim(p_payload->>'source_page'), ''), '/order'),
    'Medium'
  )
  RETURNING id INTO v_request_id;

  INSERT INTO public.request_tracking_secrets (request_id, secret_hash, secret_salt, is_active)
  VALUES (v_request_id, v_secret_hash, v_salt_hex, true);

  INSERT INTO public.request_status_history (request_id, previous_status, new_status, changed_by_name, note)
  VALUES (v_request_id, NULL, 'New Request', 'Guest Submission', 'Request created and reference code issued.');

  INSERT INTO public.request_public_updates (request_id, title, message, status_at_time, published_by_name)
  VALUES (
    v_request_id,
    'Request Received',
    'Your request has been logged with NITROX Technology and queued for team review.',
    'New Request',
    'NITROX System'
  );

  -- Atomically validate against private storage & link reference files
  IF jsonb_typeof(v_attachments) = 'array' THEN
    FOR v_att IN
      SELECT value FROM jsonb_array_elements(v_attachments) LIMIT 5
    LOOP
      v_att_path := trim(coalesce(v_att->>'storage_path', v_att->>'storagePath', ''));
      v_att_name := left(regexp_replace(trim(coalesce(v_att->>'file_name', v_att->>'fileName', '')), '[^a-zA-Z0-9._-]', '_', 'g'), 180);
      v_att_mime := lower(left(trim(coalesce(v_att->>'mime_type', v_att->>'mimeType', '')), 120));
      v_att_size := coalesce(
        nullif(regexp_replace(coalesce(v_att->>'file_size_bytes', v_att->>'fileSizeBytes', ''), '[^0-9]', '', 'g'), '')::BIGINT,
        0
      );

      IF v_att_path = '' THEN
        CONTINUE;
      END IF;

      IF v_att_path NOT LIKE 'guest-requests/%'
         OR v_att_path LIKE '%..%'
         OR v_att_path LIKE '%\%'
         OR v_att_path ~ '[[:cntrl:]]'
         OR length(v_att_path) > 300 THEN
        RAISE EXCEPTION 'Invalid private attachment storage path.';
      END IF;

      IF v_att_name = '' OR v_att_size <= 0 OR v_att_size > 10485760 THEN
        RAISE EXCEPTION 'Attachment file name or size is invalid.';
      END IF;

      IF v_att_mime = '' OR NOT (v_att_mime = ANY(v_allowed_mimes)) THEN
        RAISE EXCEPTION 'Attachment MIME type is not allowed.';
      END IF;

      IF NOT EXISTS (
        SELECT 1
        FROM storage.objects o
        WHERE o.bucket_id = 'private-attachments'
          AND o.name = v_att_path
      ) THEN
        RAISE EXCEPTION 'Uploaded attachment was not found in private storage. Broken attachment references are blocked.';
      END IF;

      INSERT INTO public.request_files (
        request_id,
        file_kind,
        bucket_name,
        storage_path,
        file_name,
        mime_type,
        file_size_bytes,
        is_published_to_client
      ) VALUES (
        v_request_id,
        'reference',
        'private-attachments',
        v_att_path,
        v_att_name,
        v_att_mime,
        v_att_size,
        false
      );

      UPDATE public.guest_upload_tickets
      SET status = 'consumed',
          consumed_at = timezone('utc', now())
      WHERE storage_path = v_att_path;

      v_attached_count := v_attached_count + 1;
    END LOOP;
  END IF;

  INSERT INTO public.request_audit_logs (request_id, reference_code, actor_type, actor_label, action, details)
  VALUES (
    v_request_id,
    v_ref_code,
    'guest',
    'Guest Client',
    'request_created',
    jsonb_build_object(
      'attachments_linked', v_attached_count,
      'client_country', v_country
    )
  );

  RETURN jsonb_build_object(
    'id', v_request_id,
    'reference_code', v_ref_code,
    'tracking_secret', v_secret_raw,
    'request_type', v_req_type,
    'current_status', 'New Request',
    'attachments_linked', v_attached_count,
    'created_at', timezone('utc', now())
  );
END;
$$;

REVOKE ALL ON FUNCTION public.guest_submit_client_request(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.guest_submit_client_request(JSONB) TO anon, authenticated;

COMMIT;
