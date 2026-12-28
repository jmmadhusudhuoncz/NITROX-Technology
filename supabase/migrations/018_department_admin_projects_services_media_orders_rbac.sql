-- =============================================================================
-- MIGRATION 018: DEPARTMENT ADMIN PERMISSIONS UPDATE (PROJECTS, SERVICES,
--                MEDIA, ASSIGNED ORDERS/BOOKINGS & CLIENT MESSAGING)
-- =============================================================================
-- Preserves all 4 existing admin accounts, passwords, existing orders, projects,
-- services, clients, media, and public/Client Portal workflows.
--
-- Security Model:
--   1. Main Super Admin (super_admin — Madhu):
--      Exclusive authority over Homepage, About & Content, Teams, Global Settings,
--      Admin Account Management, Role & Permission Management, Global Activity Logs,
--      Careers, Enquiries, Client Directory, Tools & Skills, Global SEO, Database &
--      Storage Config, and Security Audit — plus full override on all records.
--   2. Department Admins (creative_admin — Jibon, marketing_admin — Rocky,
--      project_admin — Bayazid):
--      * Full Project CRUD (projects, project_images, project_categories, demo_projects)
--      * Full Services CRUD (services, service_categories)
--      * Authorized Media File Management (upload, replace, organize, delete authorized
--        files in content buckets; protected system/brand/hero/team paths & private
--        enquiry/career buckets remain Super Admin exclusive)
--      * Assigned Client Orders & Specialist Bookings (read & update status/progress;
--        reassignment & deletion reserved for Main Super Admin)
--      * Assigned Client Messaging (read, reply, mark unread as read; history is
--        immutable — message edits/deletes reserved for Main Super Admin)
--      * Assigned Deliverables (upload & publish; deletion reserved for Main Super Admin)
--   3. Full Audit Trail:
--      * Every create/update/delete on projects, services, media, orders, bookings,
--        and deliverables is automatically logged to public.activity_logs for
--        Main Super Admin visibility and override governance.
--   4. Zero trust on user-editable profile metadata; roles are read exclusively
--      from public.agency_admin_roles bound to auth.uid().
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. NON-DESTRUCTIVE SCHEMA ENHANCEMENTS (UNREAD MESSAGES + MEDIA ORGANIZATION)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'order_messages'
  ) THEN
    ALTER TABLE public.order_messages
      ADD COLUMN IF NOT EXISTS is_read boolean NOT NULL DEFAULT false;
    ALTER TABLE public.order_messages
      ADD COLUMN IF NOT EXISTS read_at timestamptz;
    CREATE INDEX IF NOT EXISTS idx_order_messages_order_read
      ON public.order_messages (order_id, is_read, created_at DESC);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'asset_library'
  ) THEN
    ALTER TABLE public.asset_library
      ADD COLUMN IF NOT EXISTS uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
    ALTER TABLE public.asset_library
      ADD COLUMN IF NOT EXISTS folder text NOT NULL DEFAULT 'uploads';
    ALTER TABLE public.asset_library
      ADD COLUMN IF NOT EXISTS department_role text;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'media_assets'
  ) THEN
    ALTER TABLE public.media_assets
      ADD COLUMN IF NOT EXISTS uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
    ALTER TABLE public.media_assets
      ADD COLUMN IF NOT EXISTS department_role text;
  END IF;
END $$;

-- Helper to drop existing policies cleanly before recreating strict policies
CREATE OR REPLACE FUNCTION public._nitrox_drop_table_policies_018(p_table text)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  pol record;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = p_table
  ) THEN
    RETURN;
  END IF;

  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', p_table);

  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = p_table
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, p_table);
  END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. UPDATED SERVER-SIDE MODULE ACCESS RPC (can_access_admin_module)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_access_admin_module(p_module text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_mod text;
BEGIN
  v_role := public.current_agency_role();
  IF v_role IS NULL THEN
    RETURN false;
  END IF;

  IF v_role = 'super_admin' THEN
    RETURN true;
  END IF;

  v_mod := lower(trim(coalesce(p_module, '')));

  -- Shared Department Admin modules (Projects, Services, Media, Orders, Messaging, Deliverables, Tasks, Profile)
  IF v_mod IN (
    'dept_dashboard',
    'projects_manager',
    'services_manager',
    'dept_media_manager',
    'dept_assigned_orders',
    'dept_client_messages',
    'dept_assigned_deliverables',
    'dept_task_status',
    'dept_profile'
  ) THEN
    RETURN true;
  END IF;

  -- Role-specific department task & project workspaces
  IF v_role = 'creative_admin' AND v_mod IN ('dept_assigned_projects') THEN
    RETURN true;
  END IF;

  IF v_role = 'marketing_admin' AND v_mod IN ('dept_marketing_tasks') THEN
    RETURN true;
  END IF;

  IF v_role = 'project_admin' AND v_mod IN ('dept_assigned_projects', 'dept_security_tasks') THEN
    RETURN true;
  END IF;

  -- All Main Super Admin exclusive modules (Homepage, About/Content, Teams, Global Settings,
  -- Admin Accounts, Role Permissions, Activity Logs, Database/Storage, Security Audit, SEO, etc.)
  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.can_access_admin_module(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_admin_module(text) TO authenticated;

-- Helper: validates whether a bucket + path is authorized for Department Admin media actions
CREATE OR REPLACE FUNCTION public.is_authorized_dept_media_path(
  p_bucket text,
  p_path text,
  p_is_delete boolean DEFAULT false
)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_bucket text := lower(trim(coalesce(p_bucket, '')));
  v_path text := lower(trim(coalesce(p_path, '')));
BEGIN
  IF v_path LIKE '%..%' THEN
    RETURN false;
  END IF;

  IF v_bucket NOT IN (
    'website-media',
    'public-assets',
    'project-covers',
    'project-gallery',
    'project-videos'
  ) THEN
    RETURN false;
  END IF;

  -- Protected system and brand asset prefixes remain Super Admin exclusive
  IF v_path LIKE 'system/%' OR v_path LIKE 'brand/%' THEN
    RETURN false;
  END IF;

  -- Prevent Department Admins from deleting homepage hero or team member photos
  IF p_is_delete AND (v_path LIKE 'hero/%' OR v_path LIKE 'team/%') THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.is_authorized_dept_media_path(text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_authorized_dept_media_path(text, text, boolean) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. PROJECTS & SERVICES TABLES — ENABLE FULL CRUD FOR ALL 4 ACTIVE ADMINS
--    (Public still reads published rows only; all mutations audited in DB)
-- -----------------------------------------------------------------------------

-- 3A. public.projects
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'projects'
  ) THEN
    PERFORM public._nitrox_drop_table_policies_018('projects');

    CREATE POLICY "rbac018_projects_select"
      ON public.projects FOR SELECT
      TO anon, authenticated
      USING (
        is_published = true
        OR public.is_nitrox_admin()
      );

    CREATE POLICY "rbac018_projects_admin_insert"
      ON public.projects FOR INSERT
      TO authenticated
      WITH CHECK (public.is_nitrox_admin());

    CREATE POLICY "rbac018_projects_admin_update"
      ON public.projects FOR UPDATE
      TO authenticated
      USING (public.is_nitrox_admin())
      WITH CHECK (public.is_nitrox_admin());

    CREATE POLICY "rbac018_projects_admin_delete"
      ON public.projects FOR DELETE
      TO authenticated
      USING (public.is_nitrox_admin());
  END IF;
END $$;

-- 3B. public.project_images
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'project_images'
  ) THEN
    PERFORM public._nitrox_drop_table_policies_018('project_images');

    CREATE POLICY "rbac018_project_images_select"
      ON public.project_images FOR SELECT
      TO anon, authenticated
      USING (
        public.is_nitrox_admin()
        OR EXISTS (
          SELECT 1 FROM public.projects p
          WHERE p.id = project_images.project_id AND p.is_published = true
        )
      );

    CREATE POLICY "rbac018_project_images_admin_manage"
      ON public.project_images FOR ALL
      TO authenticated
      USING (public.is_nitrox_admin())
      WITH CHECK (public.is_nitrox_admin());
  END IF;
END $$;

-- 3C. public.project_categories
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'project_categories'
  ) THEN
    PERFORM public._nitrox_drop_table_policies_018('project_categories');

    CREATE POLICY "rbac018_project_categories_select"
      ON public.project_categories FOR SELECT
      TO anon, authenticated
      USING (is_published = true OR public.is_nitrox_admin());

    CREATE POLICY "rbac018_project_categories_admin_manage"
      ON public.project_categories FOR ALL
      TO authenticated
      USING (public.is_nitrox_admin())
      WITH CHECK (public.is_nitrox_admin());
  END IF;
END $$;

-- 3D. public.demo_projects
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'demo_projects'
  ) THEN
    PERFORM public._nitrox_drop_table_policies_018('demo_projects');

    CREATE POLICY "rbac018_demo_projects_select"
      ON public.demo_projects FOR SELECT
      TO anon, authenticated
      USING (is_published = true OR public.is_nitrox_admin());

    CREATE POLICY "rbac018_demo_projects_admin_manage"
      ON public.demo_projects FOR ALL
      TO authenticated
      USING (public.is_nitrox_admin())
      WITH CHECK (public.is_nitrox_admin());
  END IF;
END $$;

-- 3E. public.services
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'services'
  ) THEN
    PERFORM public._nitrox_drop_table_policies_018('services');

    CREATE POLICY "rbac018_services_select"
      ON public.services FOR SELECT
      TO anon, authenticated
      USING (is_published = true OR public.is_nitrox_admin());

    CREATE POLICY "rbac018_services_admin_insert"
      ON public.services FOR INSERT
      TO authenticated
      WITH CHECK (public.is_nitrox_admin());

    CREATE POLICY "rbac018_services_admin_update"
      ON public.services FOR UPDATE
      TO authenticated
      USING (public.is_nitrox_admin())
      WITH CHECK (public.is_nitrox_admin());

    CREATE POLICY "rbac018_services_admin_delete"
      ON public.services FOR DELETE
      TO authenticated
      USING (public.is_nitrox_admin());
  END IF;
END $$;

-- 3F. public.service_categories
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_categories'
  ) THEN
    PERFORM public._nitrox_drop_table_policies_018('service_categories');

    CREATE POLICY "rbac018_service_categories_select"
      ON public.service_categories FOR SELECT
      TO anon, authenticated
      USING (is_published = true OR public.is_nitrox_admin());

    CREATE POLICY "rbac018_service_categories_admin_manage"
      ON public.service_categories FOR ALL
      TO authenticated
      USING (public.is_nitrox_admin())
      WITH CHECK (public.is_nitrox_admin());
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. MEDIA LIBRARY TABLES — AUTHORIZED MEDIA MANAGEMENT FOR DEPARTMENT ADMINS
--    (Protected private buckets & system/brand/hero/team paths stay Super Admin only)
-- -----------------------------------------------------------------------------

-- 4A. public.asset_library
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'asset_library'
  ) THEN
    PERFORM public._nitrox_drop_table_policies_018('asset_library');

    CREATE POLICY "rbac018_asset_library_select"
      ON public.asset_library FOR SELECT
      TO anon, authenticated
      USING (
        visibility = 'public'
        OR public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(bucket_name, storage_path, false)
        )
      );

    CREATE POLICY "rbac018_asset_library_insert"
      ON public.asset_library FOR INSERT
      TO authenticated
      WITH CHECK (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(bucket_name, storage_path, false)
        )
      );

    CREATE POLICY "rbac018_asset_library_update"
      ON public.asset_library FOR UPDATE
      TO authenticated
      USING (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(bucket_name, storage_path, false)
        )
      )
      WITH CHECK (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(bucket_name, storage_path, false)
        )
      );

    CREATE POLICY "rbac018_asset_library_delete"
      ON public.asset_library FOR DELETE
      TO authenticated
      USING (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(bucket_name, storage_path, true)
        )
      );
  END IF;
END $$;

-- 4B. public.media_assets
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'media_assets'
  ) THEN
    PERFORM public._nitrox_drop_table_policies_018('media_assets');

    CREATE POLICY "rbac018_media_assets_select"
      ON public.media_assets FOR SELECT
      TO anon, authenticated
      USING (
        is_public = true
        OR public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(bucket_id, storage_path, false)
        )
      );

    CREATE POLICY "rbac018_media_assets_insert"
      ON public.media_assets FOR INSERT
      TO authenticated
      WITH CHECK (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(bucket_id, storage_path, false)
        )
      );

    CREATE POLICY "rbac018_media_assets_update"
      ON public.media_assets FOR UPDATE
      TO authenticated
      USING (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(bucket_id, storage_path, false)
        )
      )
      WITH CHECK (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(bucket_id, storage_path, false)
        )
      );

    CREATE POLICY "rbac018_media_assets_delete"
      ON public.media_assets FOR DELETE
      TO authenticated
      USING (
        public.is_super_admin()
        OR (
          public.is_nitrox_admin()
          AND public.is_authorized_dept_media_path(bucket_id, storage_path, true)
        )
      );
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. ORDER MESSAGES — ADD READ-RECEIPT UPDATE POLICY WITH IMMUTABILITY TRIGGER
--    (Department Admins can mark assigned client messages read, NEVER alter text
--     or delete conversation history; only Super Admin can delete.)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'order_messages'
  ) THEN
    DROP POLICY IF EXISTS "rbac018_order_messages_mark_read_update" ON public.order_messages;
    CREATE POLICY "rbac018_order_messages_mark_read_update"
      ON public.order_messages FOR UPDATE
      TO authenticated
      USING (
        public.is_super_admin()
        OR public.is_order_assigned_to_current_admin(order_id)
      )
      WITH CHECK (
        public.is_super_admin()
        OR public.is_order_assigned_to_current_admin(order_id)
      );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.protect_order_messages_immutability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_super_admin() THEN
    RETURN NEW;
  END IF;

  -- Department Admins may ONLY update read status (is_read, read_at), never edit message history
  IF NEW.order_id IS DISTINCT FROM OLD.order_id
    OR NEW.sender_role IS DISTINCT FROM OLD.sender_role
    OR NEW.sender_name IS DISTINCT FROM OLD.sender_name
    OR NEW.message IS DISTINCT FROM OLD.message
    OR NEW.attachment_url IS DISTINCT FROM OLD.attachment_url
  THEN
    RAISE EXCEPTION 'Permission denied: Conversation history is immutable. Department Admins can only mark messages as read.';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'order_messages'
  ) THEN
    DROP TRIGGER IF EXISTS trg_protect_order_messages_immutability ON public.order_messages;
    CREATE TRIGGER trg_protect_order_messages_immutability
      BEFORE UPDATE ON public.order_messages
      FOR EACH ROW
      EXECUTE FUNCTION public.protect_order_messages_immutability();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 6. STORAGE BUCKET RLS POLICIES (CONTENT & DELIVERABLE UPLOADS FOR DEPT ADMINS)
--    * Authorized content buckets (website-media, public-assets, project-covers,
--      project-gallery, project-videos) -> all 4 active admins can upload,
--      replace, and delete non-protected paths.
--    * Protected prefixes (system/, brand/, and delete on hero/, team/) ->
--      MAIN SUPER ADMIN ONLY.
--    * Private buckets (enquiry-attachments, career-resumes, private-documents) ->
--      MAIN SUPER ADMIN ONLY.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "nitrox_public_buckets_admin_write" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_admin_write"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    name NOT LIKE '%..%'
    AND (
      (
        bucket_id IN ('website-media', 'public-assets', 'project-covers', 'project-gallery', 'project-videos')
        AND public.is_super_admin()
      )
      OR (
        public.is_nitrox_admin()
        AND public.is_authorized_dept_media_path(bucket_id, name, false)
      )
    )
  );

DROP POLICY IF EXISTS "nitrox_public_buckets_admin_update" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    (
      bucket_id IN ('website-media', 'public-assets', 'project-covers', 'project-gallery', 'project-videos')
      AND public.is_super_admin()
    )
    OR (
      public.is_nitrox_admin()
      AND public.is_authorized_dept_media_path(bucket_id, name, false)
    )
  )
  WITH CHECK (
    name NOT LIKE '%..%'
    AND (
      (
        bucket_id IN ('website-media', 'public-assets', 'project-covers', 'project-gallery', 'project-videos')
        AND public.is_super_admin()
      )
      OR (
        public.is_nitrox_admin()
        AND public.is_authorized_dept_media_path(bucket_id, name, false)
      )
    )
  );

DROP POLICY IF EXISTS "nitrox_public_buckets_admin_delete" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    (
      bucket_id IN ('website-media', 'public-assets', 'project-covers', 'project-gallery', 'project-videos')
      AND public.is_super_admin()
    )
    OR (
      public.is_nitrox_admin()
      AND public.is_authorized_dept_media_path(bucket_id, name, true)
    )
  );

-- -----------------------------------------------------------------------------
-- 7. IMMUTABLE AUDIT LOG TRIGGERS FOR MAIN SUPER ADMIN OVERSIGHT
--    Every Project, Service, Media, Order, Booking, and Deliverable mutation by
--    any admin is recorded automatically in public.activity_logs.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_tbl text;
  v_audit_tables text[] := ARRAY[
    'projects',
    'services',
    'asset_library',
    'media_assets',
    'service_orders',
    'order_deliverables',
    'specialist_bookings'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_audit_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = v_tbl
    ) THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_audit_%I ON public.%I', v_tbl, v_tbl);
      EXECUTE format(
        'CREATE TRIGGER trg_audit_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.audit_admin_mutation()',
        v_tbl,
        v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- Clean up temporary helper function
DROP FUNCTION IF EXISTS public._nitrox_drop_table_policies_018(text);

COMMIT;
