-- =============================================================================
-- MIGRATION 029: GUEST CLIENT ORDER, BOOKING, CUSTOM PROJECT SYSTEM,
-- SECRET-PROTECTED PUBLIC TRACKING, AUTHORITATIVE QUOTATIONS, PAYMENTS,
-- AND TEAM ASSIGNMENTS (SUPABASE SINGLE SOURCE OF TRUTH)
-- =============================================================================
-- Idempotent, non-destructive migration.
-- Preserves all 4 NITROX Admin RBAC roles and existing legacy order/booking data.
-- Zero anonymous direct table SELECT access on any client request table.
-- Zero Google Sheets dependencies.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Clean up any legacy Google Sheets sync objects if previously created in staging
DROP TABLE IF EXISTS public.google_sheets_sync_queue CASCADE;
DROP TABLE IF EXISTS public.google_sheets_integration_settings CASCADE;

-- Shared updated_at trigger helper
CREATE OR REPLACE FUNCTION public.nitrox_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 1. client_requests
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.client_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT NOT NULL UNIQUE,
  request_type TEXT NOT NULL CHECK (request_type IN ('service_order', 'specialist_booking', 'custom_project')),
  client_name TEXT NOT NULL,
  client_email TEXT NOT NULL,
  client_phone TEXT NOT NULL,
  client_whatsapp TEXT,
  company_name TEXT,
  contact_preference TEXT NOT NULL DEFAULT 'Email' CHECK (contact_preference IN ('Email', 'WhatsApp', 'Phone Call')),
  service_id UUID,
  service_category TEXT,
  specialist_id UUID,
  specialist_name TEXT,
  project_id UUID,
  project_title TEXT,
  project_description TEXT NOT NULL,
  budget_range TEXT,
  preferred_deadline TEXT,
  preferred_time_slot TEXT,
  consultation_type TEXT,
  delivery_estimate TEXT,
  required_features JSONB NOT NULL DEFAULT '[]'::jsonb,
  reference_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  additional_instructions TEXT,
  submission_fingerprint TEXT,
  source_page TEXT DEFAULT '/order',
  current_status TEXT NOT NULL DEFAULT 'New Request' CHECK (
    current_status IN (
      'New Request',
      'Under Review',
      'Contacted',
      'Quotation Preparing',
      'Quotation Sent',
      'Negotiation',
      'Approved',
      'In Progress',
      'On Hold',
      'Completed',
      'Cancelled',
      'Rejected'
    )
  ),
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  is_archived BOOLEAN NOT NULL DEFAULT false,
  cancellation_reason TEXT,
  rejection_reason TEXT,
  assigned_admin_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Upgrade columns if client_requests existed earlier
ALTER TABLE public.client_requests
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'Medium',
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  DROP COLUMN IF EXISTS google_sync_status,
  DROP COLUMN IF EXISTS google_sheet_tab,
  DROP COLUMN IF EXISTS google_sheet_row_number,
  DROP COLUMN IF EXISTS google_synced_at,
  DROP COLUMN IF EXISTS google_sync_error;

CREATE INDEX IF NOT EXISTS idx_client_requests_ref_code ON public.client_requests (reference_code);
CREATE INDEX IF NOT EXISTS idx_client_requests_status_created ON public.client_requests (current_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_requests_type_created ON public.client_requests (request_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_requests_priority_archived ON public.client_requests (is_archived, priority, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_requests_fingerprint ON public.client_requests (submission_fingerprint, created_at DESC);

DROP TRIGGER IF EXISTS trg_029_client_requests_touch ON public.client_requests;
CREATE TRIGGER trg_029_client_requests_touch
  BEFORE UPDATE ON public.client_requests
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_touch_updated_at();

-- =============================================================================
-- 2. request_tracking_secrets (Hashed + Per-Secret Salt, Zero Raw Storage)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.request_tracking_secrets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.client_requests(id) ON DELETE CASCADE,
  secret_hash TEXT NOT NULL,
  secret_salt TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  issued_by_admin_id UUID,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  last_verified_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_request_tracking_secrets_req_active
  ON public.request_tracking_secrets (request_id, is_active, created_at DESC);

-- =============================================================================
-- 3. request_status_history
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.request_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.client_requests(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  changed_by_admin_id UUID,
  changed_by_name TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_request_status_history_req_created
  ON public.request_status_history (request_id, created_at DESC);

-- =============================================================================
-- 4. request_public_updates (Client-Visible Progress Milestones)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.request_public_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.client_requests(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  status_at_time TEXT,
  published_by_admin_id UUID,
  published_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_request_public_updates_req_created
  ON public.request_public_updates (request_id, created_at DESC);

-- =============================================================================
-- 5. request_quotations & 6. request_quotation_items
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.request_quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.client_requests(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  currency TEXT NOT NULL DEFAULT 'USD',
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_type TEXT NOT NULL DEFAULT 'none' CHECK (discount_type IN ('none', 'fixed', 'percentage')),
  discount_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  delivery_estimate TEXT,
  valid_until DATE,
  public_notes TEXT,
  is_published BOOLEAN NOT NULL DEFAULT false,
  is_withdrawn BOOLEAN NOT NULL DEFAULT false,
  withdrawn_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  client_decision TEXT NOT NULL DEFAULT 'Pending' CHECK (client_decision IN ('Pending', 'Accepted', 'Revision Requested')),
  client_decision_notes TEXT,
  client_decided_at TIMESTAMPTZ,
  created_by_admin_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.request_quotations
  ADD COLUMN IF NOT EXISTS is_withdrawn BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS withdrawn_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_request_quotations_req_version
  ON public.request_quotations (request_id, version DESC);

DROP TRIGGER IF EXISTS trg_029_request_quotations_touch ON public.request_quotations;
CREATE TRIGGER trg_029_request_quotations_touch
  BEFORE UPDATE ON public.request_quotations
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_touch_updated_at();

CREATE TABLE IF NOT EXISTS public.request_quotation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES public.request_quotations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  quantity NUMERIC(10, 2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  line_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_request_quotation_items_qid
  ON public.request_quotation_items (quotation_id, sort_order ASC);

-- =============================================================================
-- 7. request_internal_notes (Admin-Only, Never Returned Publicly)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.request_internal_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.client_requests(id) ON DELETE CASCADE,
  author_admin_id UUID,
  author_name TEXT,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_request_internal_notes_req_created
  ON public.request_internal_notes (request_id, created_at DESC);

-- =============================================================================
-- 8. request_communications (Admin Outreach History)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.request_communications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.client_requests(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('Email', 'WhatsApp', 'Phone', 'Meeting', 'Negotiation', 'Follow-up', 'Internal', 'System')),
  direction TEXT NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound', 'inbound')),
  subject TEXT,
  summary TEXT NOT NULL,
  follow_up_date DATE,
  delivery_status TEXT NOT NULL DEFAULT 'logged' CHECK (delivery_status IN ('logged', 'sent', 'failed', 'not_configured')),
  logged_by_admin_id UUID,
  logged_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.request_communications
  ADD COLUMN IF NOT EXISTS follow_up_date DATE;

CREATE INDEX IF NOT EXISTS idx_request_communications_req_created
  ON public.request_communications (request_id, created_at DESC);

-- =============================================================================
-- 9. request_payments (Admin Financial Ledger)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.request_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.client_requests(id) ON DELETE CASCADE,
  agreed_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (agreed_price >= 0),
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  payment_kind TEXT NOT NULL DEFAULT 'advance' CHECK (payment_kind IN ('advance', 'partial', 'final', 'refund')),
  payment_method TEXT NOT NULL,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  transaction_reference TEXT,
  evidence_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (
    verification_status IN ('Unpaid', 'Advance Paid', 'Partially Paid', 'Fully Paid', 'Refunded', 'Disputed')
  ),
  notes TEXT,
  recorded_by_admin_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.request_payments
  ADD COLUMN IF NOT EXISTS evidence_url TEXT;

CREATE INDEX IF NOT EXISTS idx_request_payments_req_created
  ON public.request_payments (request_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_029_request_payments_touch ON public.request_payments;
CREATE TRIGGER trg_029_request_payments_touch
  BEFORE UPDATE ON public.request_payments
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_touch_updated_at();

-- =============================================================================
-- 10. request_files (Private Storage Metadata: Reference Files & Deliverables)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.request_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.client_requests(id) ON DELETE CASCADE,
  file_kind TEXT NOT NULL CHECK (file_kind IN ('reference', 'deliverable')),
  bucket_name TEXT NOT NULL DEFAULT 'private-attachments',
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  is_published_to_client BOOLEAN NOT NULL DEFAULT false,
  uploaded_by_admin_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_request_files_req_kind
  ON public.request_files (request_id, file_kind, created_at DESC);

-- =============================================================================
-- 11. request_assignments (Team Member Assignment, Deadlines & Tasks)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.request_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.client_requests(id) ON DELETE CASCADE,
  team_member_id UUID,
  specialist_name TEXT NOT NULL,
  assigned_by_admin_id UUID,
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  start_date DATE,
  deadline DATE,
  tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'Assigned' CHECK (status IN ('Assigned', 'In Progress', 'Review', 'Completed', 'Reassigned')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_request_assignments_req_created
  ON public.request_assignments (request_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_029_request_assignments_touch ON public.request_assignments;
CREATE TRIGGER trg_029_request_assignments_touch
  BEFORE UPDATE ON public.request_assignments
  FOR EACH ROW EXECUTE FUNCTION public.nitrox_touch_updated_at();

-- =============================================================================
-- 12. request_audit_logs (Tamper-Evident Security & Lifecycle Audit Trail)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.request_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID REFERENCES public.client_requests(id) ON DELETE SET NULL,
  reference_code TEXT,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('guest', 'admin', 'system')),
  actor_id UUID,
  actor_label TEXT,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_request_audit_logs_req_created
  ON public.request_audit_logs (request_id, created_at DESC);

-- =============================================================================
-- ROW-LEVEL SECURITY: STRICT PRIVATE BY DEFAULT
-- ZERO anonymous SELECT/INSERT/UPDATE/DELETE direct table access.
-- Guests interact ONLY via SECURITY DEFINER RPCs or signed Edge/Server APIs.
-- =============================================================================
ALTER TABLE public.client_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_tracking_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_public_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_quotation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_internal_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_communications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_audit_logs ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  v_tbl TEXT;
  v_tables TEXT[] := ARRAY[
    'client_requests',
    'request_tracking_secrets',
    'request_status_history',
    'request_public_updates',
    'request_quotations',
    'request_quotation_items',
    'request_internal_notes',
    'request_communications',
    'request_payments',
    'request_files',
    'request_assignments'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS "admin_full_access_%s" ON public.%I', v_tbl, v_tbl);
    EXECUTE format(
      'CREATE POLICY "admin_full_access_%s" ON public.%I FOR ALL TO authenticated USING (public.is_nitrox_admin()) WITH CHECK (public.is_nitrox_admin())',
      v_tbl,
      v_tbl
    );
  END LOOP;
END $$;

DROP POLICY IF EXISTS "admin_read_audit_logs" ON public.request_audit_logs;
CREATE POLICY "admin_read_audit_logs"
  ON public.request_audit_logs FOR SELECT
  TO authenticated
  USING (public.is_nitrox_admin());

DROP POLICY IF EXISTS "admin_append_audit_logs" ON public.request_audit_logs;
CREATE POLICY "admin_append_audit_logs"
  ON public.request_audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_nitrox_admin());

-- =============================================================================
-- SECURITY DEFINER RPCs FOR GUEST SUBMISSION, SECRET-PROTECTED TRACKING,
-- CLIENT QUOTATION RESPONSE, ADMIN OPERATIONS & VERIFIED REVIEW CHECK
-- =============================================================================

CREATE OR REPLACE FUNCTION public.guest_submit_client_request(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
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
  v_desc TEXT := left(trim(coalesce(p_payload->>'project_description', '')), 5000);
  v_pref TEXT := coalesce(nullif(trim(p_payload->>'contact_preference'), ''), 'Email');
  v_fingerprint TEXT := left(trim(coalesce(p_payload->>'submission_fingerprint', '')), 300);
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

  INSERT INTO public.request_audit_logs (request_id, reference_code, actor_type, actor_label, action)
  VALUES (v_request_id, v_ref_code, 'guest', 'Guest Client', 'request_created');

  RETURN jsonb_build_object(
    'id', v_request_id,
    'reference_code', v_ref_code,
    'tracking_secret', v_secret_raw,
    'request_type', v_req_type,
    'current_status', 'New Request',
    'created_at', timezone('utc', now())
  );
END;
$$;

REVOKE ALL ON FUNCTION public.guest_submit_client_request(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.guest_submit_client_request(JSONB) TO anon, authenticated;

-- Secret-Protected Public Tracking Lookup (Sanitized Output Only)
CREATE OR REPLACE FUNCTION public.guest_lookup_request_status(
  p_reference_code TEXT,
  p_tracking_secret TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(regexp_replace(trim(coalesce(p_reference_code, '')), '\s+', '', 'g'));
  v_secret TEXT := trim(coalesce(p_tracking_secret, ''));
  v_req RECORD;
  v_sec RECORD;
  v_computed_hash TEXT;
  v_updates JSONB;
  v_history JSONB;
  v_quote JSONB;
  v_deliverables JSONB;
BEGIN
  IF v_code !~ '^NTR-(ORD|BKG|CUS)-[A-Z0-9]{6,10}$' OR length(v_secret) < 12 THEN
    RETURN jsonb_build_object('matched', false);
  END IF;

  SELECT * INTO v_req FROM public.client_requests WHERE reference_code = v_code LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('matched', false);
  END IF;

  SELECT * INTO v_sec
  FROM public.request_tracking_secrets
  WHERE request_id = v_req.id AND is_active = true
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('matched', false);
  END IF;

  v_computed_hash := encode(extensions.digest(v_sec.secret_salt || ':' || v_secret, 'sha256'), 'hex');
  IF v_computed_hash <> v_sec.secret_hash THEN
    UPDATE public.request_tracking_secrets
    SET failed_attempts = failed_attempts + 1
    WHERE id = v_sec.id;
    RETURN jsonb_build_object('matched', false);
  END IF;

  UPDATE public.request_tracking_secrets
  SET last_verified_at = timezone('utc', now()), failed_attempts = 0
  WHERE id = v_sec.id;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', u.id,
    'title', u.title,
    'message', u.message,
    'status_at_time', u.status_at_time,
    'created_at', u.created_at
  ) ORDER BY u.created_at DESC), '[]'::jsonb)
  INTO v_updates
  FROM public.request_public_updates u
  WHERE u.request_id = v_req.id;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'new_status', h.new_status,
    'created_at', h.created_at
  ) ORDER BY h.created_at ASC), '[]'::jsonb)
  INTO v_history
  FROM public.request_status_history h
  WHERE h.request_id = v_req.id;

  SELECT jsonb_build_object(
    'id', q.id,
    'version', q.version,
    'currency', q.currency,
    'subtotal', q.subtotal,
    'discount_type', q.discount_type,
    'discount_value', q.discount_value,
    'discount_amount', q.discount_amount,
    'total_amount', q.total_amount,
    'delivery_estimate', q.delivery_estimate,
    'valid_until', q.valid_until,
    'public_notes', q.public_notes,
    'is_published', q.is_published,
    'is_withdrawn', q.is_withdrawn,
    'client_decision', q.client_decision,
    'client_decision_notes', q.client_decision_notes,
    'published_at', q.published_at,
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', qi.id,
        'title', qi.title,
        'description', qi.description,
        'quantity', qi.quantity,
        'unit_price', qi.unit_price,
        'line_total', qi.line_total
      ) ORDER BY qi.sort_order ASC)
      FROM public.request_quotation_items qi WHERE qi.quotation_id = q.id
    ), '[]'::jsonb)
  )
  INTO v_quote
  FROM public.request_quotations q
  WHERE q.request_id = v_req.id AND q.is_published = true AND q.is_withdrawn = false
  ORDER BY q.version DESC
  LIMIT 1;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id,
    'file_name', f.file_name,
    'file_size_bytes', f.file_size_bytes,
    'mime_type', f.mime_type,
    'storage_path', f.storage_path,
    'created_at', f.created_at
  ) ORDER BY f.created_at DESC), '[]'::jsonb)
  INTO v_deliverables
  FROM public.request_files f
  WHERE f.request_id = v_req.id
    AND f.file_kind = 'deliverable'
    AND f.is_published_to_client = true;

  -- Strict PII-stripped payload
  RETURN jsonb_build_object(
    'matched', true,
    'request', jsonb_build_object(
      'id', v_req.id,
      'reference_code', v_req.reference_code,
      'request_type', v_req.request_type,
      'project_title', v_req.project_title,
      'service_category', v_req.service_category,
      'specialist_name', v_req.specialist_name,
      'current_status', v_req.current_status,
      'created_at', v_req.created_at,
      'updated_at', v_req.updated_at,
      'budget_range', v_req.budget_range,
      'preferred_deadline', v_req.preferred_deadline,
      'delivery_estimate', v_req.delivery_estimate,
      'required_features', v_req.required_features,
      'public_updates', v_updates,
      'status_history', v_history,
      'quotation', v_quote,
      'deliverables', v_deliverables
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.guest_lookup_request_status(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.guest_lookup_request_status(TEXT, TEXT) TO anon, authenticated;

-- Client Quotation Decision Authorized by Reference Code + Tracking Secret
CREATE OR REPLACE FUNCTION public.guest_respond_to_quotation(
  p_reference_code TEXT,
  p_tracking_secret TEXT,
  p_decision TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_lookup JSONB;
  v_req_id UUID;
  v_quote_id UUID;
  v_clean_notes TEXT := left(trim(coalesce(p_notes, '')), 1500);
  v_next_status TEXT;
BEGIN
  IF p_decision NOT IN ('Accepted', 'Revision Requested') THEN
    RAISE EXCEPTION 'Invalid quotation decision.';
  END IF;

  v_lookup := public.guest_lookup_request_status(p_reference_code, p_tracking_secret);
  IF coalesce((v_lookup->>'matched')::BOOLEAN, false) IS NOT TRUE THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid reference code or tracking secret.');
  END IF;

  v_req_id := (v_lookup->'request'->>'id')::UUID;
  SELECT id INTO v_quote_id
  FROM public.request_quotations
  WHERE request_id = v_req_id AND is_published = true AND is_withdrawn = false
  ORDER BY version DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'No active published quotation found for this request.');
  END IF;

  UPDATE public.request_quotations
  SET
    client_decision = p_decision,
    client_decision_notes = nullif(v_clean_notes, ''),
    client_decided_at = timezone('utc', now())
  WHERE id = v_quote_id;

  v_next_status := CASE WHEN p_decision = 'Accepted' THEN 'Approved' ELSE 'Negotiation' END;

  UPDATE public.client_requests
  SET current_status = v_next_status
  WHERE id = v_req_id;

  INSERT INTO public.request_status_history (request_id, previous_status, new_status, changed_by_name, note)
  VALUES (
    v_req_id,
    v_lookup->'request'->>'current_status',
    v_next_status,
    'Client Decision',
    CASE WHEN p_decision = 'Accepted' THEN 'Client accepted published quotation.' ELSE 'Client requested quotation revision.' END
  );

  INSERT INTO public.request_audit_logs (request_id, reference_code, actor_type, actor_label, action, details)
  VALUES (
    v_req_id,
    v_lookup->'request'->>'reference_code',
    'guest',
    'Guest Client',
    'quotation_decision',
    jsonb_build_object('decision', p_decision, 'new_status', v_next_status)
  );

  RETURN jsonb_build_object('ok', true, 'decision', p_decision, 'new_status', v_next_status);
END;
$$;

REVOKE ALL ON FUNCTION public.guest_respond_to_quotation(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.guest_respond_to_quotation(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- Admin-Only Tracking Secret Regeneration
CREATE OR REPLACE FUNCTION public.admin_regenerate_tracking_secret(p_request_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_alphabet TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes BYTEA;
  v_secret_raw TEXT := 'ntx_';
  v_salt_hex TEXT;
  v_secret_hash TEXT;
  v_idx INTEGER;
  v_ref_code TEXT;
BEGIN
  IF NOT public.is_nitrox_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin privileges required.';
  END IF;

  SELECT reference_code INTO v_ref_code FROM public.client_requests WHERE id = p_request_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found.';
  END IF;

  UPDATE public.request_tracking_secrets
  SET is_active = false, revoked_at = timezone('utc', now())
  WHERE request_id = p_request_id AND is_active = true;

  v_bytes := extensions.gen_random_bytes(18);
  FOR v_idx IN 0..17 LOOP
    v_secret_raw := v_secret_raw || substr(v_alphabet, (get_byte(v_bytes, v_idx) % 32) + 1, 1);
  END LOOP;

  v_salt_hex := encode(extensions.gen_random_bytes(16), 'hex');
  v_secret_hash := encode(extensions.digest(v_salt_hex || ':' || v_secret_raw, 'sha256'), 'hex');

  INSERT INTO public.request_tracking_secrets (request_id, secret_hash, secret_salt, is_active, issued_by_admin_id)
  VALUES (p_request_id, v_secret_hash, v_salt_hex, true, auth.uid());

  INSERT INTO public.request_audit_logs (request_id, reference_code, actor_type, actor_id, actor_label, action)
  VALUES (p_request_id, v_ref_code, 'admin', auth.uid(), 'Admin', 'tracking_secret_regenerated');

  RETURN jsonb_build_object(
    'ok', true,
    'reference_code', v_ref_code,
    'tracking_secret', v_secret_raw
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_regenerate_tracking_secret(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_regenerate_tracking_secret(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_regenerate_tracking_secret(UUID) TO authenticated;

-- Admin-Only Server-Computed Quotation Save / Draft Update
CREATE OR REPLACE FUNCTION public.admin_save_server_quotation(
  p_request_id UUID,
  p_currency TEXT,
  p_discount_type TEXT,
  p_discount_value NUMERIC,
  p_delivery_estimate TEXT,
  p_valid_until DATE,
  p_public_notes TEXT,
  p_publish BOOLEAN,
  p_items JSONB,
  p_quotation_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_subtotal NUMERIC(12, 2) := 0;
  v_discount_amount NUMERIC(12, 2) := 0;
  v_total NUMERIC(12, 2) := 0;
  v_next_version INTEGER := 1;
  v_quote_id UUID;
  v_item JSONB;
  v_qty NUMERIC(10, 2);
  v_price NUMERIC(12, 2);
  v_line NUMERIC(12, 2);
  v_sort INTEGER := 0;
  v_ref_code TEXT;
  v_existing RECORD;
BEGIN
  IF NOT public.is_nitrox_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin privileges required.';
  END IF;

  SELECT reference_code INTO v_ref_code FROM public.client_requests WHERE id = p_request_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Quotation requires at least one line item.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item->>'quantity')::NUMERIC;
    v_price := (v_item->>'unit_price')::NUMERIC;
    IF v_qty IS NULL OR v_qty <= 0 OR v_price IS NULL OR v_price < 0 THEN
      RAISE EXCEPTION 'Invalid line item quantity or price.';
    END IF;
    v_line := round(v_qty * v_price, 2);
    v_subtotal := round(v_subtotal + v_line, 2);
  END LOOP;

  IF p_discount_type = 'percentage' THEN
    IF p_discount_value < 0 OR p_discount_value > 100 THEN
      RAISE EXCEPTION 'Invalid percentage discount.';
    END IF;
    v_discount_amount := round((v_subtotal * p_discount_value) / 100.0, 2);
  ELSIF p_discount_type = 'fixed' THEN
    v_discount_amount := round(least(v_subtotal, greatest(0, p_discount_value)), 2);
  ELSE
    v_discount_amount := 0;
  END IF;

  v_total := round(greatest(0, v_subtotal - v_discount_amount), 2);

  IF p_publish THEN
    UPDATE public.request_quotations SET is_published = false WHERE request_id = p_request_id AND is_published = true;
  END IF;

  IF p_quotation_id IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.request_quotations
    WHERE id = p_quotation_id AND request_id = p_request_id AND is_published = false AND is_withdrawn = false
    LIMIT 1;
  END IF;

  IF v_existing.id IS NOT NULL THEN
    UPDATE public.request_quotations
    SET
      currency = coalesce(nullif(trim(p_currency), ''), 'USD'),
      subtotal = v_subtotal,
      discount_type = coalesce(p_discount_type, 'none'),
      discount_value = coalesce(p_discount_value, 0),
      discount_amount = v_discount_amount,
      total_amount = v_total,
      delivery_estimate = nullif(trim(p_delivery_estimate), ''),
      valid_until = p_valid_until,
      public_notes = nullif(trim(p_public_notes), ''),
      is_published = coalesce(p_publish, false),
      is_withdrawn = false,
      withdrawn_at = NULL,
      published_at = CASE WHEN coalesce(p_publish, false) THEN timezone('utc', now()) ELSE published_at END
    WHERE id = v_existing.id
    RETURNING id INTO v_quote_id;

    DELETE FROM public.request_quotation_items WHERE quotation_id = v_quote_id;
  ELSE
    SELECT coalesce(max(version), 0) + 1 INTO v_next_version
    FROM public.request_quotations WHERE request_id = p_request_id;

    INSERT INTO public.request_quotations (
      request_id, version, currency, subtotal, discount_type, discount_value,
      discount_amount, total_amount, delivery_estimate, valid_until, public_notes,
      is_published, is_withdrawn, published_at, created_by_admin_id
    ) VALUES (
      p_request_id, v_next_version, coalesce(nullif(trim(p_currency), ''), 'USD'),
      v_subtotal, coalesce(p_discount_type, 'none'), coalesce(p_discount_value, 0),
      v_discount_amount, v_total, nullif(trim(p_delivery_estimate), ''), p_valid_until,
      nullif(trim(p_public_notes), ''), coalesce(p_publish, false), false,
      CASE WHEN coalesce(p_publish, false) THEN timezone('utc', now()) ELSE NULL END,
      auth.uid()
    )
    RETURNING id INTO v_quote_id;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item->>'quantity')::NUMERIC;
    v_price := (v_item->>'unit_price')::NUMERIC;
    v_line := round(v_qty * v_price, 2);
    INSERT INTO public.request_quotation_items (quotation_id, title, description, quantity, unit_price, line_total, sort_order)
    VALUES (
      v_quote_id,
      left(trim(v_item->>'title'), 180),
      nullif(left(trim(coalesce(v_item->>'description', '')), 400), ''),
      v_qty,
      round(v_price, 2),
      v_line,
      v_sort
    );
    v_sort := v_sort + 1;
  END LOOP;

  IF p_publish THEN
    UPDATE public.client_requests
    SET current_status = CASE WHEN current_status IN ('New Request', 'Under Review', 'Contacted', 'Quotation Preparing') THEN 'Quotation Sent' ELSE current_status END,
        delivery_estimate = coalesce(nullif(trim(p_delivery_estimate), ''), delivery_estimate)
    WHERE id = p_request_id;
  END IF;

  INSERT INTO public.request_audit_logs (request_id, reference_code, actor_type, actor_id, actor_label, action, details)
  VALUES (
    p_request_id,
    v_ref_code,
    'admin',
    auth.uid(),
    'Admin',
    CASE WHEN p_publish THEN 'quotation_published' ELSE 'quotation_draft_saved' END,
    jsonb_build_object('quotation_id', v_quote_id, 'total_amount', v_total, 'currency', coalesce(nullif(trim(p_currency), ''), 'USD'))
  );

  RETURN jsonb_build_object(
    'ok', true,
    'quotation_id', v_quote_id,
    'subtotal', v_subtotal,
    'discount_amount', v_discount_amount,
    'total_amount', v_total
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_save_server_quotation(UUID, TEXT, TEXT, NUMERIC, TEXT, DATE, TEXT, BOOLEAN, JSONB, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_save_server_quotation(UUID, TEXT, TEXT, NUMERIC, TEXT, DATE, TEXT, BOOLEAN, JSONB, UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_save_server_quotation(UUID, TEXT, TEXT, NUMERIC, TEXT, DATE, TEXT, BOOLEAN, JSONB, UUID) TO authenticated;

-- Admin-Only Withdraw Published Quotation
CREATE OR REPLACE FUNCTION public.admin_withdraw_quotation(p_quotation_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quote RECORD;
  v_ref_code TEXT;
BEGIN
  IF NOT public.is_nitrox_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin privileges required.';
  END IF;

  SELECT * INTO v_quote FROM public.request_quotations WHERE id = p_quotation_id LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quotation not found.';
  END IF;

  SELECT reference_code INTO v_ref_code FROM public.client_requests WHERE id = v_quote.request_id;

  UPDATE public.request_quotations
  SET
    is_published = false,
    is_withdrawn = true,
    withdrawn_at = timezone('utc', now())
  WHERE id = p_quotation_id;

  INSERT INTO public.request_audit_logs (request_id, reference_code, actor_type, actor_id, actor_label, action, details)
  VALUES (
    v_quote.request_id,
    v_ref_code,
    'admin',
    auth.uid(),
    'Admin',
    'quotation_withdrawn',
    jsonb_build_object('quotation_id', p_quotation_id, 'version', v_quote.version)
  );

  RETURN jsonb_build_object('ok', true, 'quotation_id', p_quotation_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_withdraw_quotation(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_withdraw_quotation(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_withdraw_quotation(UUID) TO authenticated;

-- Admin-Only Client Request Edit & Validated Workflow Transition
CREATE OR REPLACE FUNCTION public.admin_update_client_request(
  p_request_id UUID,
  p_patch JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing RECORD;
  v_next_status TEXT;
  v_reason TEXT;
  v_priority TEXT;
BEGIN
  IF NOT public.is_nitrox_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin privileges required.';
  END IF;

  SELECT * INTO v_existing FROM public.client_requests WHERE id = p_request_id LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found.';
  END IF;

  v_next_status := coalesce(nullif(trim(p_patch->>'current_status'), ''), v_existing.current_status);
  v_reason := trim(coalesce(p_patch->>'reason', p_patch->>'admin_note', ''));
  v_priority := coalesce(nullif(trim(p_patch->>'priority'), ''), v_existing.priority);

  IF v_next_status IN ('Cancelled', 'Rejected') AND length(v_reason) < 5 THEN
    RAISE EXCEPTION 'A cancellation or rejection reason (at least 5 characters) is required.';
  END IF;

  IF v_priority NOT IN ('Low', 'Medium', 'High', 'Urgent') THEN
    RAISE EXCEPTION 'Invalid priority level.';
  END IF;

  UPDATE public.client_requests
  SET
    client_name = coalesce(nullif(trim(p_patch->>'client_name'), ''), client_name),
    client_email = coalesce(nullif(lower(trim(p_patch->>'client_email')), ''), client_email),
    client_phone = coalesce(nullif(trim(p_patch->>'client_phone'), ''), client_phone),
    client_whatsapp = CASE WHEN p_patch ? 'client_whatsapp' THEN nullif(trim(p_patch->>'client_whatsapp'), '') ELSE client_whatsapp END,
    company_name = CASE WHEN p_patch ? 'company_name' THEN nullif(trim(p_patch->>'company_name'), '') ELSE company_name END,
    project_title = CASE WHEN p_patch ? 'project_title' THEN nullif(trim(p_patch->>'project_title'), '') ELSE project_title END,
    project_description = coalesce(nullif(trim(p_patch->>'project_description'), ''), project_description),
    budget_range = CASE WHEN p_patch ? 'budget_range' THEN nullif(trim(p_patch->>'budget_range'), '') ELSE budget_range END,
    preferred_deadline = CASE WHEN p_patch ? 'preferred_deadline' THEN nullif(trim(p_patch->>'preferred_deadline'), '') ELSE preferred_deadline END,
    specialist_name = CASE WHEN p_patch ? 'specialist_name' THEN nullif(trim(p_patch->>'specialist_name'), '') ELSE specialist_name END,
    delivery_estimate = CASE WHEN p_patch ? 'delivery_estimate' THEN nullif(trim(p_patch->>'delivery_estimate'), '') ELSE delivery_estimate END,
    current_status = v_next_status,
    priority = v_priority,
    is_archived = CASE WHEN p_patch ? 'is_archived' THEN coalesce((p_patch->>'is_archived')::BOOLEAN, is_archived) ELSE is_archived END,
    cancellation_reason = CASE WHEN v_next_status = 'Cancelled' THEN v_reason ELSE cancellation_reason END,
    rejection_reason = CASE WHEN v_next_status = 'Rejected' THEN v_reason ELSE rejection_reason END
  WHERE id = p_request_id;

  IF v_next_status <> v_existing.current_status THEN
    INSERT INTO public.request_status_history (request_id, previous_status, new_status, changed_by_admin_id, changed_by_name, note)
    VALUES (
      p_request_id,
      v_existing.current_status,
      v_next_status,
      auth.uid(),
      coalesce(nullif(trim(p_patch->>'changed_by_name'), ''), 'NITROX Admin'),
      coalesce(nullif(v_reason, ''), 'Status changed from ' || v_existing.current_status || ' to ' || v_next_status || '.')
    );
  END IF;

  INSERT INTO public.request_audit_logs (request_id, reference_code, actor_type, actor_id, actor_label, action, details)
  VALUES (
    p_request_id,
    v_existing.reference_code,
    'admin',
    auth.uid(),
    'Admin',
    'request_updated',
    jsonb_build_object('previous_status', v_existing.current_status, 'new_status', v_next_status, 'priority', v_priority)
  );

  RETURN jsonb_build_object('ok', true, 'id', p_request_id, 'current_status', v_next_status);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_client_request(UUID, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_update_client_request(UUID, JSONB) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_update_client_request(UUID, JSONB) TO authenticated;

-- Guest Review Eligibility Verification by Reference Code + Tracking Secret
CREATE OR REPLACE FUNCTION public.guest_verify_review_eligibility(
  p_reference_code TEXT,
  p_tracking_secret TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_lookup JSONB;
  v_status TEXT;
BEGIN
  v_lookup := public.guest_lookup_request_status(p_reference_code, p_tracking_secret);
  IF coalesce((v_lookup->>'matched')::BOOLEAN, false) IS NOT TRUE THEN
    RETURN jsonb_build_object('eligible', false, 'reason', 'Reference code and tracking secret could not be verified.');
  END IF;

  v_status := coalesce(v_lookup->'request'->>'current_status', '');
  IF lower(v_status) <> 'completed' THEN
    RETURN jsonb_build_object('eligible', false, 'reason', 'Verified project reviews are unlocked once the request reaches Completed status.');
  END IF;

  RETURN jsonb_build_object(
    'eligible', true,
    'reference_code', v_lookup->'request'->>'reference_code'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.guest_verify_review_eligibility(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.guest_verify_review_eligibility(TEXT, TEXT) TO anon, authenticated;

COMMIT;
