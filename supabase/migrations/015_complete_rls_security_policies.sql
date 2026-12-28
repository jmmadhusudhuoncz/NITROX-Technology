-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 015: COMPLETE RLS SECURITY POLICIES
-- Enforces strict PostgreSQL Row-Level Security across:
--   - public.service_categories & public.services
--   - public.project_categories, public.projects & public.project_images
--   - public.contact_enquiries & public.enquiry_attachments
--   - public.careers & public.career_applications
--   - public.media_assets
--   - public.activity_logs
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. VERIFIED SECURITY DEFINER ROLE CHECK HELPERS
--    Always bind search_path = public and verify against auth.uid().
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_nitrox_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.agency_admin_roles aar
    WHERE aar.user_id = auth.uid()
      AND aar.is_active = true
      AND aar.role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin')
  )
  OR EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND coalesce(ur.is_active, true) = true
      AND ur.role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.has_agency_role(required_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.agency_admin_roles aar
    WHERE aar.user_id = auth.uid()
      AND aar.is_active = true
      AND (aar.role = 'super_admin' OR aar.role = required_role)
  )
  OR EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND coalesce(ur.is_active, true) = true
      AND (ur.role = 'super_admin' OR ur.role = required_role)
  );
$$;

REVOKE ALL ON FUNCTION public.is_nitrox_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_nitrox_admin() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.has_agency_role(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_agency_role(text) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. ENABLE ROW-LEVEL SECURITY ON ALL CORE TABLES
-- -----------------------------------------------------------------------------
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enquiry_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.careers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.career_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 3. SERVICES & SERVICE CATEGORIES POLICIES
--    Public: read published only.
--    Admins (super_admin, marketing_admin): full CRUD.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "rls_service_categories_public_read" ON public.service_categories;
CREATE POLICY "rls_service_categories_public_read"
  ON public.service_categories FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_nitrox_admin());

DROP POLICY IF EXISTS "rls_service_categories_admin_manage" ON public.service_categories;
CREATE POLICY "rls_service_categories_admin_manage"
  ON public.service_categories FOR ALL
  TO authenticated
  USING (public.has_agency_role('super_admin') OR public.has_agency_role('marketing_admin'))
  WITH CHECK (public.has_agency_role('super_admin') OR public.has_agency_role('marketing_admin'));

DROP POLICY IF EXISTS "rls_services_public_read" ON public.services;
CREATE POLICY "rls_services_public_read"
  ON public.services FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_nitrox_admin());

DROP POLICY IF EXISTS "rls_services_admin_manage" ON public.services;
CREATE POLICY "rls_services_admin_manage"
  ON public.services FOR ALL
  TO authenticated
  USING (public.has_agency_role('super_admin') OR public.has_agency_role('marketing_admin'))
  WITH CHECK (public.has_agency_role('super_admin') OR public.has_agency_role('marketing_admin'));

-- -----------------------------------------------------------------------------
-- 4. PROJECTS, PROJECT CATEGORIES & PROJECT IMAGES POLICIES
--    Public: read published only.
--    Admins (super_admin, creative_admin, project_admin): full CRUD.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "rls_project_categories_public_read" ON public.project_categories;
CREATE POLICY "rls_project_categories_public_read"
  ON public.project_categories FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_nitrox_admin());

DROP POLICY IF EXISTS "rls_project_categories_admin_manage" ON public.project_categories;
CREATE POLICY "rls_project_categories_admin_manage"
  ON public.project_categories FOR ALL
  TO authenticated
  USING (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('creative_admin')
    OR public.has_agency_role('project_admin')
  )
  WITH CHECK (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('creative_admin')
    OR public.has_agency_role('project_admin')
  );

DROP POLICY IF EXISTS "rls_projects_public_read" ON public.projects;
CREATE POLICY "rls_projects_public_read"
  ON public.projects FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_nitrox_admin());

DROP POLICY IF EXISTS "rls_projects_admin_manage" ON public.projects;
CREATE POLICY "rls_projects_admin_manage"
  ON public.projects FOR ALL
  TO authenticated
  USING (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('creative_admin')
    OR public.has_agency_role('project_admin')
  )
  WITH CHECK (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('creative_admin')
    OR public.has_agency_role('project_admin')
  );

DROP POLICY IF EXISTS "rls_project_images_public_read" ON public.project_images;
CREATE POLICY "rls_project_images_public_read"
  ON public.project_images FOR SELECT
  TO anon, authenticated
  USING (
    public.is_nitrox_admin()
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_images.project_id AND p.is_published = true
    )
  );

DROP POLICY IF EXISTS "rls_project_images_admin_manage" ON public.project_images;
CREATE POLICY "rls_project_images_admin_manage"
  ON public.project_images FOR ALL
  TO authenticated
  USING (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('creative_admin')
    OR public.has_agency_role('project_admin')
  )
  WITH CHECK (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('creative_admin')
    OR public.has_agency_role('project_admin')
  );

-- -----------------------------------------------------------------------------
-- 5. CONTACT ENQUIRIES & ATTACHMENTS POLICIES
--    Public: validated INSERT only (status pinned to 'new', no public SELECT).
--    Admins (super_admin, project_admin, marketing_admin): full CRUD.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "rls_contact_enquiries_public_insert" ON public.contact_enquiries;
CREATE POLICY "rls_contact_enquiries_public_insert"
  ON public.contact_enquiries FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(coalesce(name, ''))) >= 2
    AND char_length(trim(coalesce(email, ''))) >= 5
    AND position('@' in trim(email)) > 1
    AND char_length(trim(coalesce(message, ''))) >= 5
    AND status = 'new'
  );

DROP POLICY IF EXISTS "rls_contact_enquiries_admin_select" ON public.contact_enquiries;
CREATE POLICY "rls_contact_enquiries_admin_select"
  ON public.contact_enquiries FOR SELECT
  TO authenticated
  USING (public.is_nitrox_admin());

DROP POLICY IF EXISTS "rls_contact_enquiries_admin_update" ON public.contact_enquiries;
CREATE POLICY "rls_contact_enquiries_admin_update"
  ON public.contact_enquiries FOR UPDATE
  TO authenticated
  USING (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('project_admin')
    OR public.has_agency_role('marketing_admin')
  )
  WITH CHECK (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('project_admin')
    OR public.has_agency_role('marketing_admin')
  );

DROP POLICY IF EXISTS "rls_contact_enquiries_admin_delete" ON public.contact_enquiries;
CREATE POLICY "rls_contact_enquiries_admin_delete"
  ON public.contact_enquiries FOR DELETE
  TO authenticated
  USING (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('project_admin')
  );

DROP POLICY IF EXISTS "rls_enquiry_attachments_public_insert" ON public.enquiry_attachments;
CREATE POLICY "rls_enquiry_attachments_public_insert"
  ON public.enquiry_attachments FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(coalesce(file_name, ''))) > 0
    AND file_size_bytes > 0
    AND file_size_bytes <= 15728640
    AND storage_path NOT LIKE '%..%'
  );

DROP POLICY IF EXISTS "rls_enquiry_attachments_admin_manage" ON public.enquiry_attachments;
CREATE POLICY "rls_enquiry_attachments_admin_manage"
  ON public.enquiry_attachments FOR ALL
  TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- -----------------------------------------------------------------------------
-- 6. CAREERS & CAREER APPLICATIONS POLICIES
--    Careers: public SELECT published only; Admins full CRUD.
--    Career Applications: validated public INSERT only; Admins SELECT/UPDATE/DELETE.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "rls_careers_public_read" ON public.careers;
CREATE POLICY "rls_careers_public_read"
  ON public.careers FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_nitrox_admin());

DROP POLICY IF EXISTS "rls_careers_admin_manage" ON public.careers;
CREATE POLICY "rls_careers_admin_manage"
  ON public.careers FOR ALL
  TO authenticated
  USING (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('project_admin')
  )
  WITH CHECK (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('project_admin')
  );

DROP POLICY IF EXISTS "rls_career_applications_public_insert" ON public.career_applications;
CREATE POLICY "rls_career_applications_public_insert"
  ON public.career_applications FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(coalesce(applicant_name, ''))) >= 2
    AND char_length(trim(coalesce(applicant_email, ''))) >= 5
    AND position('@' in trim(applicant_email)) > 1
    AND char_length(trim(coalesce(role_title, ''))) >= 2
    AND status = 'new'
  );

DROP POLICY IF EXISTS "rls_career_applications_admin_manage" ON public.career_applications;
CREATE POLICY "rls_career_applications_admin_manage"
  ON public.career_applications FOR ALL
  TO authenticated
  USING (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('project_admin')
  )
  WITH CHECK (
    public.has_agency_role('super_admin')
    OR public.has_agency_role('project_admin')
  );

-- -----------------------------------------------------------------------------
-- 7. MEDIA ASSETS POLICIES
--    Public: SELECT only public + published assets.
--    Admins: full CRUD.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "rls_media_assets_public_read" ON public.media_assets;
CREATE POLICY "rls_media_assets_public_read"
  ON public.media_assets FOR SELECT
  TO anon, authenticated
  USING (
    (visibility = 'public' AND is_published = true)
    OR public.is_nitrox_admin()
  );

DROP POLICY IF EXISTS "rls_media_assets_admin_manage" ON public.media_assets;
CREATE POLICY "rls_media_assets_admin_manage"
  ON public.media_assets FOR ALL
  TO authenticated
  USING (public.is_nitrox_admin())
  WITH CHECK (public.is_nitrox_admin());

-- -----------------------------------------------------------------------------
-- 8. ACTIVITY LOGS POLICIES (APPEND-ONLY FOR ADMINS, NO PUBLIC READ)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "rls_activity_logs_admin_read" ON public.activity_logs;
CREATE POLICY "rls_activity_logs_admin_read"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (public.is_nitrox_admin());

DROP POLICY IF EXISTS "rls_activity_logs_admin_insert" ON public.activity_logs;
CREATE POLICY "rls_activity_logs_admin_insert"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_nitrox_admin());

COMMIT;
