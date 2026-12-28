-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 012: PRODUCTION AUDIT, RLS HARDENING & INDEXES
-- Backward-compatible, non-destructive production repair script.
-- Preserves all existing tables, records, Storage objects, and 4 Admin accounts.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 0. ENSURE HELPER RBAC FUNCTIONS EXIST BEFORE REFERENCING IN POLICIES
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_nitrox_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_nitrox_admin();
$$;

CREATE OR REPLACE FUNCTION public.has_nitrox_permission(permission_scope text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_nitrox_admin() THEN
    RETURN false;
  END IF;

  IF public.has_agency_role('super_admin') THEN
    RETURN true;
  END IF;

  CASE lower(trim(coalesce(permission_scope, '')))
    WHEN 'all' THEN
      RETURN public.has_agency_role('super_admin');
    WHEN 'orders' THEN
      RETURN public.has_agency_role('project_admin')
          OR public.has_agency_role('creative_admin')
          OR public.has_agency_role('marketing_admin');
    WHEN 'projects', 'downloads' THEN
      RETURN public.has_agency_role('creative_admin')
          OR public.has_agency_role('project_admin');
    WHEN 'services', 'reviews', 'marketing' THEN
      RETURN public.has_agency_role('marketing_admin');
    ELSE
      RETURN public.is_nitrox_admin();
  END CASE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_active_nitrox_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_nitrox_permission(text) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. ENSURE ALL REQUIRED AUDIT TABLES & COMPATIBILITY ALIASES EXIST
-- -----------------------------------------------------------------------------

-- 1A. project_assets (alias/companion to project_attachments for APK & asset metadata)
CREATE TABLE IF NOT EXISTS public.project_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  asset_type TEXT NOT NULL DEFAULT 'apk',
  label TEXT NOT NULL DEFAULT 'Android APK Package',
  file_name TEXT NOT NULL DEFAULT '',
  file_url TEXT NOT NULL DEFAULT '',
  storage_bucket TEXT NOT NULL DEFAULT 'website-media',
  storage_path TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT 'application/vnd.android.package-archive',
  file_size_bytes BIGINT,
  version_name TEXT DEFAULT '1.0.0',
  sha256_checksum TEXT,
  is_published BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1B. quotations (explicit structured quotation ledger linked to service_orders)
CREATE TABLE IF NOT EXISTS public.quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID UNIQUE REFERENCES public.service_orders(id) ON DELETE CASCADE,
  order_code TEXT NOT NULL DEFAULT '',
  client_email TEXT NOT NULL DEFAULT '',
  client_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) DEFAULT 0,
  quoted_amount TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'USD',
  notes TEXT,
  scope_summary TEXT NOT NULL DEFAULT '',
  delivery_timeline TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'accepted', 'declined', 'revised', 'revision_requested')),
  prepared_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1C. Ensure order_messages & order_deliverables have client_email for lookup
ALTER TABLE public.order_messages
  ADD COLUMN IF NOT EXISTS client_email TEXT;

ALTER TABLE public.order_deliverables
  ADD COLUMN IF NOT EXISTS client_email TEXT;

-- -----------------------------------------------------------------------------
-- 2. ENABLE ROW LEVEL SECURITY ON ALL AUDIT TABLES
-- -----------------------------------------------------------------------------
ALTER TABLE public.order_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_deliverables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 3. STRICT RLS POLICIES FOR order_messages, order_deliverables, project_assets, quotations
-- -----------------------------------------------------------------------------

-- 3A. order_messages: Admins manage all; authenticated clients read/write only on their own orders
DROP POLICY IF EXISTS "order_messages_admin_all" ON public.order_messages;
CREATE POLICY "order_messages_admin_all"
  ON public.order_messages FOR ALL
  TO authenticated
  USING (
    public.has_nitrox_permission('all')
    OR public.has_nitrox_permission('orders')
  )
  WITH CHECK (
    public.has_nitrox_permission('all')
    OR public.has_nitrox_permission('orders')
  );

DROP POLICY IF EXISTS "order_messages_client_select_own" ON public.order_messages;
CREATE POLICY "order_messages_client_select_own"
  ON public.order_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = order_messages.order_id
        AND (
          so.client_user_id = auth.uid()
          OR lower(so.client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
    )
  );

DROP POLICY IF EXISTS "order_messages_client_insert_own" ON public.order_messages;
CREATE POLICY "order_messages_client_insert_own"
  ON public.order_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_role = 'client'
    AND EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = order_messages.order_id
        AND (
          so.client_user_id = auth.uid()
          OR lower(so.client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
    )
  );

-- 3B. order_deliverables: Admins manage all; authenticated clients read only their own order deliverables
DROP POLICY IF EXISTS "order_deliverables_admin_all" ON public.order_deliverables;
CREATE POLICY "order_deliverables_admin_all"
  ON public.order_deliverables FOR ALL
  TO authenticated
  USING (
    public.has_nitrox_permission('all')
    OR public.has_nitrox_permission('orders')
  )
  WITH CHECK (
    public.has_nitrox_permission('all')
    OR public.has_nitrox_permission('orders')
  );

DROP POLICY IF EXISTS "order_deliverables_client_select_own" ON public.order_deliverables;
CREATE POLICY "order_deliverables_client_select_own"
  ON public.order_deliverables FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = order_deliverables.order_id
        AND (
          so.client_user_id = auth.uid()
          OR lower(so.client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
    )
  );

-- 3C. project_assets: Public read for published assets; authorized admins write
DROP POLICY IF EXISTS "project_assets_public_read" ON public.project_assets;
CREATE POLICY "project_assets_public_read"
  ON public.project_assets FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_active_nitrox_admin());

DROP POLICY IF EXISTS "project_assets_admin_write" ON public.project_assets;
CREATE POLICY "project_assets_admin_write"
  ON public.project_assets FOR ALL
  TO authenticated
  USING (
    public.has_nitrox_permission('all')
    OR public.has_nitrox_permission('projects')
    OR public.has_nitrox_permission('downloads')
  )
  WITH CHECK (
    public.has_nitrox_permission('all')
    OR public.has_nitrox_permission('projects')
    OR public.has_nitrox_permission('downloads')
  );

-- 3D. quotations: Admins manage all; clients read & respond only to their own quotations
DROP POLICY IF EXISTS "quotations_admin_all" ON public.quotations;
CREATE POLICY "quotations_admin_all"
  ON public.quotations FOR ALL
  TO authenticated
  USING (
    public.has_nitrox_permission('all')
    OR public.has_nitrox_permission('orders')
  )
  WITH CHECK (
    public.has_nitrox_permission('all')
    OR public.has_nitrox_permission('orders')
  );

DROP POLICY IF EXISTS "quotations_client_select_own" ON public.quotations;
CREATE POLICY "quotations_client_select_own"
  ON public.quotations FOR SELECT
  TO authenticated
  USING (
    client_user_id = auth.uid()
    OR lower(client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "quotations_client_respond_own" ON public.quotations;
CREATE POLICY "quotations_client_respond_own"
  ON public.quotations FOR UPDATE
  TO authenticated
  USING (
    client_user_id = auth.uid()
    OR lower(client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
  WITH CHECK (
    client_user_id = auth.uid()
    OR lower(client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- -----------------------------------------------------------------------------
-- 4. PERFORMANCE INDEXES ON FREQUENTLY QUERIED COLUMNS
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_services_published_order
  ON public.services (is_published, display_order);

CREATE INDEX IF NOT EXISTS idx_services_slug
  ON public.services (slug);

CREATE INDEX IF NOT EXISTS idx_projects_published_order
  ON public.projects (is_published, display_order);

CREATE INDEX IF NOT EXISTS idx_projects_slug
  ON public.projects (slug);

CREATE INDEX IF NOT EXISTS idx_team_members_published_order
  ON public.team_members (is_published, display_order);

CREATE INDEX IF NOT EXISTS idx_testimonials_published_order
  ON public.testimonials (is_published, display_order);

CREATE INDEX IF NOT EXISTS idx_service_orders_order_code
  ON public.service_orders (order_code);

CREATE INDEX IF NOT EXISTS idx_service_orders_client_email
  ON public.service_orders (lower(client_email));

CREATE INDEX IF NOT EXISTS idx_service_orders_client_user_id
  ON public.service_orders (client_user_id);

CREATE INDEX IF NOT EXISTS idx_order_messages_order_id
  ON public.order_messages (order_id, created_at);

CREATE INDEX IF NOT EXISTS idx_order_deliverables_order_id
  ON public.order_deliverables (order_id);

CREATE INDEX IF NOT EXISTS idx_project_assets_project_id
  ON public.project_assets (project_id, is_published);

CREATE INDEX IF NOT EXISTS idx_quotations_order_id
  ON public.quotations (order_id);

COMMIT;
