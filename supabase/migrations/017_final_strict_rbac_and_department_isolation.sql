-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 017: FINAL STRICT ADMIN RBAC & DEPARTMENT ISOLATION
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL & Supabase RLS security architecture:
--   1. Preserves all 4 existing admin accounts, passwords, orders, bookings,
--      projects, and client records.
--   2. Enforces server-side RBAC strictly via public.agency_admin_roles bound
--      to auth.uid() (NEVER trusts user-editable auth.jwt()->'user_metadata').
--   3. Locks all global CMS, settings, SEO, team, service, career, media,
--      contact inbox, activity log, and admin RBAC tables EXCLUSIVELY to the
--      Main Super Admin (super_admin — Mr. Madhu Sudhuon Barman).
--   4. Scopes Department Admins (creative_admin, marketing_admin, project_admin)
--      strictly to assigned projects, assigned orders/bookings, relevant client
--      messages, assigned deliverables, and department tasks.
--   5. Adds anti-privilege-escalation triggers, immutable security audit log
--      triggers, and server-side module permission verification RPC.
--   6. Preserves all public website read policies and Client Portal workflows.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. NON-DESTRUCTIVE ASSIGNMENT COLUMNS & DEPARTMENT TASKS TABLE
-- -----------------------------------------------------------------------------
ALTER TABLE public.service_orders
  ADD COLUMN IF NOT EXISTS assigned_admin_role TEXT
    CHECK (assigned_admin_role IS NULL OR assigned_admin_role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin')),
  ADD COLUMN IF NOT EXISTS assigned_admin_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS assigned_admin_role TEXT
    CHECK (assigned_admin_role IS NULL OR assigned_admin_role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin')),
  ADD COLUMN IF NOT EXISTS assigned_admin_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'specialist_bookings'
  ) THEN
    ALTER TABLE public.specialist_bookings
      ADD COLUMN IF NOT EXISTS assigned_admin_role TEXT
        CHECK (assigned_admin_role IS NULL OR assigned_admin_role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.department_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  task_category TEXT NOT NULL DEFAULT 'general'
    CHECK (task_category IN ('creative', 'marketing', 'security', 'project', 'general')),
  assigned_role TEXT NOT NULL
    CHECK (assigned_role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin')),
  assigned_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  related_order_id UUID REFERENCES public.service_orders(id) ON DELETE SET NULL,
  related_project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'critical')),
  status TEXT NOT NULL DEFAULT 'todo'
    CHECK (status IN ('todo', 'in_progress', 'in_review', 'blocked', 'completed')),
  progress_percent INTEGER NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
  due_date DATE,
  status_notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_department_tasks_assigned_role ON public.department_tasks(assigned_role);
CREATE INDEX IF NOT EXISTS idx_department_tasks_status ON public.department_tasks(status);
CREATE INDEX IF NOT EXISTS idx_department_tasks_category ON public.department_tasks(task_category);
CREATE INDEX IF NOT EXISTS idx_service_orders_assigned_role ON public.service_orders(assigned_admin_role);
CREATE INDEX IF NOT EXISTS idx_projects_assigned_role ON public.projects(assigned_admin_role);

-- Backfill assigned_admin_role on existing projects without overwriting manual assignments
UPDATE public.projects
SET assigned_admin_role = CASE
  WHEN lower(coalesce(assigned_department, '') || ' ' || coalesce(assigned_member_name, '')) ~ '(creative|3d|game|ui/ux|ui-ux|jibon)' THEN 'creative_admin'
  WHEN lower(coalesce(assigned_department, '') || ' ' || coalesce(assigned_member_name, '')) ~ '(marketing|graphic|brand|rocky)' THEN 'marketing_admin'
  WHEN lower(coalesce(assigned_department, '') || ' ' || coalesce(assigned_member_name, '')) ~ '(project|cybersecurity|security|bayazid)' THEN 'project_admin'
  ELSE 'super_admin'
END
WHERE assigned_admin_role IS NULL;

-- Backfill assigned_admin_role on existing service_orders without overwriting manual assignments
UPDATE public.service_orders
SET assigned_admin_role = CASE
  WHEN lower(coalesce(preferred_department, '') || ' ' || coalesce(preferred_specialist_name, '') || ' ' || coalesce(service_name, '')) ~ '(creative|3d|game|ui/ux|ui-ux|jibon)' THEN 'creative_admin'
  WHEN lower(coalesce(preferred_department, '') || ' ' || coalesce(preferred_specialist_name, '') || ' ' || coalesce(service_name, '')) ~ '(marketing|graphic|brand|logo|social|rocky)' THEN 'marketing_admin'
  WHEN lower(coalesce(preferred_department, '') || ' ' || coalesce(preferred_specialist_name, '') || ' ' || coalesce(service_name, '')) ~ '(project|cybersecurity|security|audit|bayazid)' THEN 'project_admin'
  ELSE assigned_admin_role
END
WHERE assigned_admin_role IS NULL;

-- -----------------------------------------------------------------------------
-- 2. AUTHORITATIVE SERVER-SIDE ROLE & PERMISSION FUNCTIONS (ZERO METADATA TRUST)
--    Always reads strictly from public.agency_admin_roles bound to auth.uid().
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_agency_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT aar.role
  FROM public.agency_admin_roles aar
  WHERE aar.user_id = auth.uid()
    AND aar.is_active = true
    AND aar.role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin')
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(public.current_agency_role() = 'super_admin', false);
$$;

CREATE OR REPLACE FUNCTION public.is_nitrox_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_agency_role() IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.is_agency_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_agency_role() IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.has_agency_role(required_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.current_agency_role() IS NULL THEN false
    WHEN public.current_agency_role() = 'super_admin' THEN true
    ELSE public.current_agency_role() = required_role
  END;
$$;

CREATE OR REPLACE FUNCTION public.department_matches_role(
  p_department text,
  p_specialist text,
  p_role text
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_role = 'super_admin' THEN true
    WHEN p_role = 'creative_admin' THEN
      lower(coalesce(p_department, '') || ' ' || coalesce(p_specialist, ''))
        ~ '(creative|3d|game|ui/ux|ui-ux|design|jibon)'
    WHEN p_role = 'marketing_admin' THEN
      lower(coalesce(p_department, '') || ' ' || coalesce(p_specialist, ''))
        ~ '(marketing|graphic|brand|logo|social|campaign|rocky)'
    WHEN p_role = 'project_admin' THEN
      lower(coalesce(p_department, '') || ' ' || coalesce(p_specialist, ''))
        ~ '(project|cybersecurity|security|management|audit|qa|bayazid)'
    ELSE false
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_order_assigned_to_current_admin(p_order_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.is_super_admin() THEN true
    WHEN public.current_agency_role() IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.service_orders so
      WHERE so.id = p_order_id
        AND (
          so.assigned_admin_user_id = auth.uid()
          OR so.assigned_admin_role = public.current_agency_role()
          OR (
            so.assigned_admin_role IS NULL
            AND public.department_matches_role(
              coalesce(so.preferred_department, so.service_name),
              so.preferred_specialist_name,
              public.current_agency_role()
            )
          )
        )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_project_assigned_to_current_admin(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.is_super_admin() THEN true
    WHEN public.current_agency_role() IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.projects pr
      WHERE pr.id = p_project_id
        AND (
          pr.assigned_admin_user_id = auth.uid()
          OR pr.assigned_admin_role = public.current_agency_role()
          OR (
            pr.assigned_admin_role IS NULL
            AND public.department_matches_role(
              pr.assigned_department,
              pr.assigned_member_name,
              public.current_agency_role()
            )
          )
        )
    )
  END;
$$;

-- Server-side authoritative module permission validator RPC
CREATE OR REPLACE FUNCTION public.can_access_admin_module(module_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.current_agency_role() IS NULL THEN false
    WHEN public.current_agency_role() = 'super_admin' THEN true
    WHEN public.current_agency_role() = 'creative_admin' THEN
      module_key IN (
        'dept_dashboard',
        'dept_assigned_projects',
        'dept_assigned_orders',
        'dept_client_messages',
        'dept_assigned_deliverables',
        'dept_task_status',
        'dept_profile'
      )
    WHEN public.current_agency_role() = 'marketing_admin' THEN
      module_key IN (
        'dept_dashboard',
        'dept_marketing_tasks',
        'dept_assigned_orders',
        'dept_client_messages',
        'dept_assigned_deliverables',
        'dept_task_status',
        'dept_profile'
      )
    WHEN public.current_agency_role() = 'project_admin' THEN
      module_key IN (
        'dept_dashboard',
        'dept_assigned_projects',
        'dept_assigned_orders',
        'dept_client_messages',
        'dept_security_tasks',
        'dept_assigned_deliverables',
        'dept_task_status',
        'dept_profile'
      )
    ELSE false
  END;
$$;

REVOKE ALL ON FUNCTION public.current_agency_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_agency_role() TO authenticated;

REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.is_nitrox_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_nitrox_admin() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.is_agency_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_agency_admin() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.has_agency_role(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_agency_role(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.is_order_assigned_to_current_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_order_assigned_to_current_admin(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.is_project_assigned_to_current_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_project_assigned_to_current_admin(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.can_access_admin_module(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_admin_module(text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. HELPER TO SAFELY DROP ALL EXISTING POLICIES ON A TABLE BEFORE REBUILDING
--    Prevents legacy permissive policies from bypassing strict RBAC.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._nitrox_drop_table_policies(p_table text)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  pol RECORD;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = p_table
  ) THEN
    FOR pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = p_table
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, p_table);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', p_table);
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. LOCK GLOBAL WEBSITE CMS & SYSTEM TABLES EXCLUSIVELY TO SUPER ADMIN
--    Public website SELECT of published content is preserved everywhere.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
  global_public_read_tables TEXT[] := ARRAY[
    'site_settings',
    'navigation_items',
    'pages',
    'page_sections',
    'departments',
    'agency_solutions',
    'development_sections',
    'service_categories',
    'services',
    'project_categories',
    'team_members',
    'skill_categories',
    'skills',
    'orbit_stack_settings',
    'demo_projects',
    'site_video_animations',
    'certificates',
    'experience_milestones',
    'achievements',
    'faq_categories',
    'faqs',
    'careers',
    'robot_knowledge_base'
  ];
  has_is_published BOOLEAN;
BEGIN
  FOREACH tbl IN ARRAY global_public_read_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      PERFORM public._nitrox_drop_table_policies(tbl);

      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'is_published'
      ) INTO has_is_published;

      IF has_is_published THEN
        EXECUTE format(
          'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_super_admin())',
          'rbac_public_read_' || tbl,
          tbl
        );
      ELSE
        EXECUTE format(
          'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true)',
          'rbac_public_read_' || tbl,
          tbl
        );
      END IF;

      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin())',
        'rbac_super_admin_manage_' || tbl,
        tbl
      );
    END IF;
  END LOOP;
END $$;

-- Testimonials: public read published + public unapproved submit; ONLY super_admin moderates/manages
SELECT public._nitrox_drop_table_policies('testimonials');
CREATE POLICY "rbac_testimonials_public_read"
  ON public.testimonials FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_super_admin());

CREATE POLICY "rbac_testimonials_public_submit"
  ON public.testimonials FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    is_published = false
    AND rating >= 1 AND rating <= 5
    AND length(trim(coalesce(author_name, ''))) >= 2
    AND length(trim(coalesce(quote, ''))) >= 10
  );

CREATE POLICY "rbac_testimonials_super_admin_manage"
  ON public.testimonials FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Projects: public read published; assigned Department Admins can read assigned projects; ONLY super_admin can mutate
SELECT public._nitrox_drop_table_policies('projects');
CREATE POLICY "rbac_projects_read"
  ON public.projects FOR SELECT
  TO anon, authenticated
  USING (
    is_published = true
    OR public.is_super_admin()
    OR (
      public.current_agency_role() IN ('creative_admin', 'project_admin')
      AND (
        assigned_admin_user_id = auth.uid()
        OR assigned_admin_role = public.current_agency_role()
        OR (
          assigned_admin_role IS NULL
          AND public.department_matches_role(assigned_department, assigned_member_name, public.current_agency_role())
        )
      )
    )
  );

CREATE POLICY "rbac_projects_super_admin_manage"
  ON public.projects FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Project images: public read for published projects; ONLY super_admin mutates
SELECT public._nitrox_drop_table_policies('project_images');
CREATE POLICY "rbac_project_images_read"
  ON public.project_images FOR SELECT
  TO anon, authenticated
  USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_images.project_id AND p.is_published = true
    )
  );

CREATE POLICY "rbac_project_images_super_admin_manage"
  ON public.project_images FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Media Assets: public read public+published; ONLY super_admin manages global media
SELECT public._nitrox_drop_table_policies('media_assets');
CREATE POLICY "rbac_media_assets_public_read"
  ON public.media_assets FOR SELECT
  TO anon, authenticated
  USING (
    (visibility = 'public' AND is_published = true)
    OR public.is_super_admin()
  );

CREATE POLICY "rbac_media_assets_super_admin_manage"
  ON public.media_assets FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Contact Enquiries & Attachments: validated public INSERT; ONLY super_admin reads/manages global inbox
SELECT public._nitrox_drop_table_policies('contact_enquiries');
CREATE POLICY "rbac_contact_enquiries_public_insert"
  ON public.contact_enquiries FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(coalesce(name, ''))) >= 2
    AND char_length(trim(coalesce(email, ''))) >= 5
    AND position('@' in trim(email)) > 1
    AND char_length(trim(coalesce(message, ''))) >= 5
    AND status = 'new'
  );

CREATE POLICY "rbac_contact_enquiries_super_admin_manage"
  ON public.contact_enquiries FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

SELECT public._nitrox_drop_table_policies('enquiry_attachments');
CREATE POLICY "rbac_enquiry_attachments_public_insert"
  ON public.enquiry_attachments FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(coalesce(file_name, ''))) > 0
    AND file_size_bytes > 0
    AND file_size_bytes <= 15728640
    AND storage_path NOT LIKE '%..%'
  );

CREATE POLICY "rbac_enquiry_attachments_super_admin_manage"
  ON public.enquiry_attachments FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Career Applications: validated public INSERT; ONLY super_admin manages
SELECT public._nitrox_drop_table_policies('career_applications');
CREATE POLICY "rbac_career_applications_public_insert"
  ON public.career_applications FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(coalesce(applicant_name, ''))) >= 2
    AND char_length(trim(coalesce(applicant_email, ''))) >= 5
    AND position('@' in trim(applicant_email)) > 1
    AND char_length(trim(coalesce(role_title, ''))) >= 2
    AND status = 'new'
  );

CREATE POLICY "rbac_career_applications_super_admin_manage"
  ON public.career_applications FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- -----------------------------------------------------------------------------
-- 5. DEPARTMENT-SCOPED RLS ON OPERATIONAL TABLES (ORDERS, MESSAGES, DELIVERABLES,
--    SPECIALIST BOOKINGS, DEPARTMENT TASKS) + CLIENT WORKFLOW PRESERVATION
-- -----------------------------------------------------------------------------

-- Service Orders:
--   * Public/Client INSERT preserved for /order
--   * Client SELECT & own quotation acceptance preserved for /portal
--   * Super Admin: full CRUD
--   * Department Admins: SELECT & UPDATE ONLY orders assigned to their department
SELECT public._nitrox_drop_table_policies('service_orders');
CREATE POLICY "rbac_service_orders_public_insert"
  ON public.service_orders FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(coalesce(client_name, ''))) >= 2
    AND char_length(trim(coalesce(client_email, ''))) >= 5
    AND position('@' in trim(client_email)) > 1
  );

CREATE POLICY "rbac_service_orders_select"
  ON public.service_orders FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR client_user_id = auth.uid()
    OR lower(trim(client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
    OR public.is_order_assigned_to_current_admin(id)
  );

CREATE POLICY "rbac_service_orders_update"
  ON public.service_orders FOR UPDATE
  TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_order_assigned_to_current_admin(id)
    OR client_user_id = auth.uid()
    OR lower(trim(client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.is_order_assigned_to_current_admin(id)
    OR client_user_id = auth.uid()
    OR lower(trim(client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
  );

CREATE POLICY "rbac_service_orders_super_admin_delete"
  ON public.service_orders FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- Order Messages:
--   * Clients read/send on own orders
--   * Super Admin: full CRUD
--   * Department Admins: read/send ONLY on assigned orders
SELECT public._nitrox_drop_table_policies('order_messages');
CREATE POLICY "rbac_order_messages_select"
  ON public.order_messages FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_order_assigned_to_current_admin(order_id)
    OR EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = order_messages.order_id
        AND (
          so.client_user_id = auth.uid()
          OR lower(trim(so.client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
        )
    )
  );

CREATE POLICY "rbac_order_messages_insert"
  ON public.order_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR (
      sender_role = 'admin'
      AND public.is_order_assigned_to_current_admin(order_id)
    )
    OR (
      sender_role = 'client'
      AND EXISTS (
        SELECT 1 FROM public.service_orders so
        WHERE so.id = order_messages.order_id
          AND (
            so.client_user_id = auth.uid()
            OR lower(trim(so.client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
          )
      )
    )
  );

CREATE POLICY "rbac_order_messages_super_admin_manage"
  ON public.order_messages FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "rbac_order_messages_super_admin_delete"
  ON public.order_messages FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- Order Deliverables:
--   * Clients read deliverables on own orders
--   * Super Admin: full CRUD
--   * Department Admins: SELECT & INSERT deliverables ONLY on assigned orders
SELECT public._nitrox_drop_table_policies('order_deliverables');
CREATE POLICY "rbac_order_deliverables_select"
  ON public.order_deliverables FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_order_assigned_to_current_admin(order_id)
    OR EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = order_deliverables.order_id
        AND (
          so.client_user_id = auth.uid()
          OR lower(trim(so.client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
        )
    )
  );

CREATE POLICY "rbac_order_deliverables_insert"
  ON public.order_deliverables FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR public.is_order_assigned_to_current_admin(order_id)
  );

CREATE POLICY "rbac_order_deliverables_super_admin_update"
  ON public.order_deliverables FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "rbac_order_deliverables_super_admin_delete"
  ON public.order_deliverables FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- Specialist Bookings:
--   * Public/Client INSERT preserved for /order?mode=book
--   * Client SELECT own bookings preserved for /portal
--   * Super Admin: full CRUD
--   * Department Admins: SELECT & UPDATE ONLY bookings routed to their department
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'specialist_bookings'
  ) THEN
    PERFORM public._nitrox_drop_table_policies('specialist_bookings');

    CREATE POLICY "rbac_specialist_bookings_public_insert"
      ON public.specialist_bookings FOR INSERT
      TO anon, authenticated
      WITH CHECK (
        char_length(trim(coalesce(client_name, ''))) >= 2
        AND char_length(trim(coalesce(client_email, ''))) >= 5
        AND position('@' in trim(client_email)) > 1
      );

    CREATE POLICY "rbac_specialist_bookings_select"
      ON public.specialist_bookings FOR SELECT
      TO authenticated
      USING (
        public.is_super_admin()
        OR client_user_id = auth.uid()
        OR lower(trim(client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
        OR assigned_admin_role = public.current_agency_role()
        OR (
          assigned_admin_role IS NULL
          AND public.department_matches_role(specialist_department, specialist_name, public.current_agency_role())
        )
      );

    CREATE POLICY "rbac_specialist_bookings_update"
      ON public.specialist_bookings FOR UPDATE
      TO authenticated
      USING (
        public.is_super_admin()
        OR assigned_admin_role = public.current_agency_role()
        OR (
          assigned_admin_role IS NULL
          AND public.department_matches_role(specialist_department, specialist_name, public.current_agency_role())
        )
      )
      WITH CHECK (
        public.is_super_admin()
        OR assigned_admin_role = public.current_agency_role()
        OR (
          assigned_admin_role IS NULL
          AND public.department_matches_role(specialist_department, specialist_name, public.current_agency_role())
        )
      );

    CREATE POLICY "rbac_specialist_bookings_super_admin_delete"
      ON public.specialist_bookings FOR DELETE
      TO authenticated
      USING (public.is_super_admin());
  END IF;
END $$;

-- Department Tasks:
--   * Super Admin: full CRUD across all departments
--   * Department Admins: SELECT & UPDATE ONLY tasks assigned to their own role/user
SELECT public._nitrox_drop_table_policies('department_tasks');
CREATE POLICY "rbac_department_tasks_select"
  ON public.department_tasks FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR assigned_role = public.current_agency_role()
    OR assigned_user_id = auth.uid()
  );

CREATE POLICY "rbac_department_tasks_insert"
  ON public.department_tasks FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR (
      public.current_agency_role() IN ('creative_admin', 'marketing_admin', 'project_admin')
      AND assigned_role = public.current_agency_role()
    )
  );

CREATE POLICY "rbac_department_tasks_update"
  ON public.department_tasks FOR UPDATE
  TO authenticated
  USING (
    public.is_super_admin()
    OR assigned_role = public.current_agency_role()
    OR assigned_user_id = auth.uid()
  )
  WITH CHECK (
    public.is_super_admin()
    OR assigned_role = public.current_agency_role()
    OR assigned_user_id = auth.uid()
  );

CREATE POLICY "rbac_department_tasks_super_admin_delete"
  ON public.department_tasks FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- -----------------------------------------------------------------------------
-- 6. STRICT RBAC & AUDIT TABLES (ANTI-PRIVILEGE-ESCALATION)
-- -----------------------------------------------------------------------------

-- public.agency_admin_roles: users read own row; ONLY super_admin can insert/update/delete
SELECT public._nitrox_drop_table_policies('agency_admin_roles');
CREATE POLICY "rbac_agency_admin_roles_select"
  ON public.agency_admin_roles FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_super_admin()
  );

CREATE POLICY "rbac_agency_admin_roles_super_admin_insert"
  ON public.agency_admin_roles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

CREATE POLICY "rbac_agency_admin_roles_super_admin_update"
  ON public.agency_admin_roles FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "rbac_agency_admin_roles_super_admin_delete"
  ON public.agency_admin_roles FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- public.admin_role_allowlist: own email read; ONLY super_admin manages
SELECT public._nitrox_drop_table_policies('admin_role_allowlist');
CREATE POLICY "rbac_admin_role_allowlist_select"
  ON public.admin_role_allowlist FOR SELECT
  TO authenticated
  USING (
    lower(trim(email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
    OR public.is_super_admin()
  );

CREATE POLICY "rbac_admin_role_allowlist_super_admin_manage"
  ON public.admin_role_allowlist FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- public.user_roles: own row read; ONLY super_admin manages
SELECT public._nitrox_drop_table_policies('user_roles');
CREATE POLICY "rbac_user_roles_select"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_super_admin()
  );

CREATE POLICY "rbac_user_roles_super_admin_manage"
  ON public.user_roles FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- public.activity_logs: STRICTLY SUPER ADMIN READ ONLY; APPEND-ONLY INSERT FOR VERIFIED ADMINS
SELECT public._nitrox_drop_table_policies('activity_logs');
CREATE POLICY "rbac_activity_logs_super_admin_select"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

CREATE POLICY "rbac_activity_logs_admin_append"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_nitrox_admin()
    AND (actor_id IS NULL OR actor_id = auth.uid())
  );

-- -----------------------------------------------------------------------------
-- 7. ANTI-PRIVILEGE-ESCALATION & FIELD-PROTECTION DATABASE TRIGGERS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_admin_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role text;
BEGIN
  -- Allow postgres/service_role migrations & SECURITY DEFINER sync triggers (auth.uid() IS NULL)
  IF auth.uid() IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  v_caller_role := public.current_agency_role();

  IF v_caller_role IS DISTINCT FROM 'super_admin' THEN
    RAISE EXCEPTION 'Privilege escalation blocked: Only the Main Super Admin can modify admin accounts or roles.';
  END IF;

  -- Prevent Main Super Admin from accidentally demoting or deactivating their own account
  IF TG_OP = 'UPDATE' AND OLD.user_id = auth.uid() THEN
    IF NEW.role IS DISTINCT FROM 'super_admin' OR NEW.is_active = false THEN
      RAISE EXCEPTION 'Self-demotion blocked: Main Super Admin cannot demote or deactivate their own account.';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' AND OLD.user_id = auth.uid() THEN
    RAISE EXCEPTION 'Self-deletion blocked: Main Super Admin cannot delete their own admin role.';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_agency_admin_escalation ON public.agency_admin_roles;
CREATE TRIGGER trg_prevent_agency_admin_escalation
  BEFORE INSERT OR UPDATE OR DELETE ON public.agency_admin_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_admin_privilege_escalation();

-- Prevent Department Admins from reassigning tasks to other departments
CREATE OR REPLACE FUNCTION public.protect_department_task_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_super_admin() THEN
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.assigned_role IS DISTINCT FROM OLD.assigned_role THEN
      RAISE EXCEPTION 'Permission denied: Department Admins cannot reassign tasks to another department.';
    END IF;
    IF NEW.assigned_user_id IS DISTINCT FROM OLD.assigned_user_id THEN
      RAISE EXCEPTION 'Permission denied: Department Admins cannot change task assignee.';
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_department_task_assignment ON public.department_tasks;
CREATE TRIGGER trg_protect_department_task_assignment
  BEFORE INSERT OR UPDATE ON public.department_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_department_task_assignment();

-- Prevent Department Admins from hijacking/reassigning orders or altering client ownership
CREATE OR REPLACE FUNCTION public.protect_service_order_boundaries()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_super_admin() THEN
    RETURN NEW;
  END IF;

  -- Clients may only update quotation_status / status on their own orders
  IF public.current_agency_role() IS NULL THEN
    IF NEW.order_code IS DISTINCT FROM OLD.order_code
      OR NEW.client_email IS DISTINCT FROM OLD.client_email
      OR NEW.client_user_id IS DISTINCT FROM OLD.client_user_id
      OR NEW.assigned_admin_role IS DISTINCT FROM OLD.assigned_admin_role
      OR NEW.assigned_admin_user_id IS DISTINCT FROM OLD.assigned_admin_user_id
    THEN
      RAISE EXCEPTION 'Permission denied: Clients cannot modify protected order ownership fields.';
    END IF;
    RETURN NEW;
  END IF;

  -- Department Admins cannot alter order_code, client identity, or reassign order to another role
  IF NEW.order_code IS DISTINCT FROM OLD.order_code
    OR NEW.client_email IS DISTINCT FROM OLD.client_email
    OR NEW.client_user_id IS DISTINCT FROM OLD.client_user_id
    OR NEW.assigned_admin_role IS DISTINCT FROM OLD.assigned_admin_role
  THEN
    RAISE EXCEPTION 'Permission denied: Only Main Super Admin can reassign orders or alter client ownership.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_service_order_boundaries ON public.service_orders;
CREATE TRIGGER trg_protect_service_order_boundaries
  BEFORE UPDATE ON public.service_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_service_order_boundaries();

-- Automatic immutable audit log trigger for critical admin tables
CREATE OR REPLACE FUNCTION public.audit_admin_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entity_id text;
  v_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  v_email := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_entity_id := CASE
    WHEN TG_OP = 'DELETE' THEN coalesce((to_jsonb(OLD)->>'id'), (to_jsonb(OLD)->>'user_id'), '')
    ELSE coalesce((to_jsonb(NEW)->>'id'), (to_jsonb(NEW)->>'user_id'), '')
  END;

  INSERT INTO public.activity_logs (actor_id, actor_email, action, entity_type, entity_id, details)
  VALUES (
    auth.uid(),
    nullif(v_email, ''),
    lower(TG_OP),
    TG_TABLE_NAME,
    nullif(v_entity_id, ''),
    jsonb_build_object(
      'actor_role', public.current_agency_role(),
      'trigger', 'audit_admin_mutation'
    )
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_agency_admin_roles ON public.agency_admin_roles;
CREATE TRIGGER trg_audit_agency_admin_roles
  AFTER INSERT OR UPDATE OR DELETE ON public.agency_admin_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_admin_mutation();

DROP TRIGGER IF EXISTS trg_audit_department_tasks ON public.department_tasks;
CREATE TRIGGER trg_audit_department_tasks
  AFTER INSERT OR UPDATE OR DELETE ON public.department_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_admin_mutation();

-- -----------------------------------------------------------------------------
-- 8. STORAGE BUCKET RBAC HARDENING
--    * Global website media writes/updates/deletes -> SUPER ADMIN ONLY
--    * Department Admins -> ONLY upload order deliverables into deliverables/%
--    * Private enquiry & career buckets -> SUPER ADMIN ONLY for reads/deletes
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
        bucket_id = 'website-media'
        AND name LIKE 'deliverables/%'
        AND public.is_nitrox_admin()
      )
    )
  );

DROP POLICY IF EXISTS "nitrox_public_buckets_admin_update" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('website-media', 'public-assets', 'project-covers', 'project-gallery', 'project-videos')
    AND public.is_super_admin()
  )
  WITH CHECK (
    bucket_id IN ('website-media', 'public-assets', 'project-covers', 'project-gallery', 'project-videos')
    AND name NOT LIKE '%..%'
    AND public.is_super_admin()
  );

DROP POLICY IF EXISTS "nitrox_public_buckets_admin_delete" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('website-media', 'public-assets', 'project-covers', 'project-gallery', 'project-videos')
    AND public.is_super_admin()
  );

DROP POLICY IF EXISTS "nitrox_private_buckets_admin_read" ON storage.objects;
CREATE POLICY "nitrox_private_buckets_admin_read"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    (
      bucket_id IN ('enquiry-attachments', 'private-attachments', 'career-resumes', 'private-documents')
      AND public.is_super_admin()
    )
    OR (
      bucket_id IN ('private-attachments', 'private-documents')
      AND name LIKE 'orders/%'
      AND public.is_nitrox_admin()
    )
  );

DROP POLICY IF EXISTS "nitrox_private_buckets_admin_manage" ON storage.objects;
CREATE POLICY "nitrox_private_buckets_admin_manage"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id IN ('enquiry-attachments', 'private-attachments', 'career-resumes', 'private-documents')
    AND public.is_super_admin()
  )
  WITH CHECK (
    bucket_id IN ('enquiry-attachments', 'private-attachments', 'career-resumes', 'private-documents')
    AND name NOT LIKE '%..%'
    AND public.is_super_admin()
  );

-- -----------------------------------------------------------------------------
-- 9. SEED INITIAL DEPARTMENT TASKS (ONLY IF TABLE IS CURRENTLY EMPTY)
-- -----------------------------------------------------------------------------
INSERT INTO public.department_tasks (title, description, task_category, assigned_role, priority, status, progress_percent, status_notes)
SELECT * FROM (
  VALUES
    (
      '3D Holographic Showcase Asset Polish',
      'Refine lighting shaders, UI overlays, and responsive asset previews for assigned client interactive 3D builds.',
      'creative',
      'creative_admin',
      'high',
      'in_progress',
      65,
      'Blender lighting pass complete; preparing final WebP exports.'
    ),
    (
      'Game HUD & Component Design Spec Delivery',
      'Finalize Figma UI/UX component states and export handoff package for active client order deliverables.',
      'creative',
      'creative_admin',
      'normal',
      'in_review',
      85,
      'Awaiting final client sign-off inside Client Portal.'
    ),
    (
      'Q2 Brand Identity & Social Launch Kit',
      'Deliver campaign banners, social ad variants, and brand guidelines for assigned marketing client orders.',
      'marketing',
      'marketing_admin',
      'high',
      'in_progress',
      55,
      'Primary visual templates drafted in Illustrator & Photoshop.'
    ),
    (
      'Client Growth & Conversion Copy Audit',
      'Prepare marketing campaign briefs, ad copy variations, and deliverable summary sheets for active accounts.',
      'marketing',
      'marketing_admin',
      'normal',
      'todo',
      20,
      'Scheduled for review following client kickoff messages.'
    ),
    (
      'Supabase RLS & Endpoint Access Verification',
      'Audit assigned client deployments for strict row-level isolation, input validation, and deliverable link integrity.',
      'security',
      'project_admin',
      'critical',
      'in_progress',
      70,
      'RLS role checks validated; reviewing client deliverable download paths.'
    ),
    (
      'Milestone Timeline & Deliverable QA Sign-Off',
      'Coordinate sprint delivery dates, verify ZIP/APK integrity, and confirm client portal readiness across assigned projects.',
      'project',
      'project_admin',
      'high',
      'in_review',
      80,
      'Sprint milestones aligned with client delivery targets.'
    )
) AS seed(title, description, task_category, assigned_role, priority, status, progress_percent, status_notes)
WHERE NOT EXISTS (SELECT 1 FROM public.department_tasks LIMIT 1);

-- Clean up temporary helper function
DROP FUNCTION IF EXISTS public._nitrox_drop_table_policies(text);

COMMIT;
