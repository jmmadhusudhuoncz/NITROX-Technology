-- =============================================================================
-- 010_agency_admin_roles_rbac.sql
-- NITROX Technology — Four-Account Role-Based Admin Panel (agency_admin_roles)
-- Roles: super_admin (Mr. Madhu Sudhuon Barman), creative_admin (Mr. Jibon Barman),
--        marketing_admin (Mr. Rocky Chondor Dash), project_admin (MD Bayazid Bostame)
-- Also creates public.specialist_bookings and public.robot_knowledge_base tables.
-- =============================================================================

-- 1. Create public.agency_admin_roles table if not already present
CREATE TABLE IF NOT EXISTS public.agency_admin_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK (
    role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin')
  ),
  full_name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agency_admin_roles_email ON public.agency_admin_roles(email);
CREATE INDEX IF NOT EXISTS idx_agency_admin_roles_role ON public.agency_admin_roles(role);

-- 2. Enable Row-Level Security on public.agency_admin_roles
ALTER TABLE public.agency_admin_roles ENABLE ROW LEVEL SECURITY;

-- 3. Create SECURITY DEFINER helper public.has_agency_role(required_role text)
-- Returns TRUE if the currently authenticated user is an active super_admin
-- OR has the exact active required_role in public.agency_admin_roles.
CREATE OR REPLACE FUNCTION public.has_agency_role(required_role text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.agency_admin_roles aar
    WHERE aar.user_id = auth.uid()
      AND aar.is_active = true
      AND (
        aar.role = 'super_admin'
        OR aar.role = required_role
      )
  );
$$;

-- Convenience helper: returns true if the user holds ANY active agency admin role
CREATE OR REPLACE FUNCTION public.is_agency_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.agency_admin_roles aar
    WHERE aar.user_id = auth.uid()
      AND aar.is_active = true
      AND aar.role IN ('super_admin', 'creative_admin', 'marketing_admin', 'project_admin')
  );
$$;

GRANT EXECUTE ON FUNCTION public.has_agency_role(text) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_agency_admin() TO authenticated, anon;

-- 4. Strict RLS Policies on public.agency_admin_roles
-- Prevent self-registration as admin and prevent self-role escalation!
DROP POLICY IF EXISTS "Users can view own agency admin role" ON public.agency_admin_roles;
CREATE POLICY "Users can view own agency admin role"
  ON public.agency_admin_roles
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR public.has_agency_role('super_admin')
  );

DROP POLICY IF EXISTS "Only super_admin can insert agency_admin_roles" ON public.agency_admin_roles;
CREATE POLICY "Only super_admin can insert agency_admin_roles"
  ON public.agency_admin_roles
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_agency_role('super_admin'));

DROP POLICY IF EXISTS "Only super_admin can update agency_admin_roles" ON public.agency_admin_roles;
CREATE POLICY "Only super_admin can update agency_admin_roles"
  ON public.agency_admin_roles
  FOR UPDATE
  TO authenticated
  USING (public.has_agency_role('super_admin'))
  WITH CHECK (public.has_agency_role('super_admin'));

DROP POLICY IF EXISTS "Only super_admin can delete agency_admin_roles" ON public.agency_admin_roles;
CREATE POLICY "Only super_admin can delete agency_admin_roles"
  ON public.agency_admin_roles
  FOR DELETE
  TO authenticated
  USING (public.has_agency_role('super_admin'));

-- 5. Enforce role-specific RLS across all NITROX agency content tables
DROP POLICY IF EXISTS "Super admin manages site_settings" ON public.site_settings;
CREATE POLICY "Super admin manages site_settings"
  ON public.site_settings
  FOR ALL
  TO authenticated
  USING (public.has_agency_role('super_admin'))
  WITH CHECK (public.has_agency_role('super_admin'));

DROP POLICY IF EXISTS "Super admin manages navigation_items" ON public.navigation_items;
CREATE POLICY "Super admin manages navigation_items"
  ON public.navigation_items
  FOR ALL
  TO authenticated
  USING (public.has_agency_role('super_admin'))
  WITH CHECK (public.has_agency_role('super_admin'));

DROP POLICY IF EXISTS "Creative or Project admin manages projects" ON public.projects;
CREATE POLICY "Creative or Project admin manages projects"
  ON public.projects
  FOR ALL
  TO authenticated
  USING (
    public.has_agency_role('creative_admin')
    OR public.has_agency_role('project_admin')
  )
  WITH CHECK (
    public.has_agency_role('creative_admin')
    OR public.has_agency_role('project_admin')
  );

DROP POLICY IF EXISTS "Creative admin manages skills" ON public.skills;
CREATE POLICY "Creative admin manages skills"
  ON public.skills
  FOR ALL
  TO authenticated
  USING (public.has_agency_role('creative_admin'))
  WITH CHECK (public.has_agency_role('creative_admin'));

DROP POLICY IF EXISTS "Marketing admin manages services" ON public.services;
CREATE POLICY "Marketing admin manages services"
  ON public.services
  FOR ALL
  TO authenticated
  USING (public.has_agency_role('marketing_admin'))
  WITH CHECK (public.has_agency_role('marketing_admin'));

DROP POLICY IF EXISTS "Marketing admin manages agency_solutions" ON public.agency_solutions;
CREATE POLICY "Marketing admin manages agency_solutions"
  ON public.agency_solutions
  FOR ALL
  TO authenticated
  USING (public.has_agency_role('marketing_admin'))
  WITH CHECK (public.has_agency_role('marketing_admin'));

DROP POLICY IF EXISTS "Marketing admin manages testimonials" ON public.testimonials;
CREATE POLICY "Marketing admin manages testimonials"
  ON public.testimonials
  FOR ALL
  TO authenticated
  USING (public.has_agency_role('marketing_admin'))
  WITH CHECK (public.has_agency_role('marketing_admin'));

DROP POLICY IF EXISTS "Project admin manages team_members" ON public.team_members;
CREATE POLICY "Project admin manages team_members"
  ON public.team_members
  FOR ALL
  TO authenticated
  USING (public.has_agency_role('project_admin'))
  WITH CHECK (public.has_agency_role('project_admin'));

DROP POLICY IF EXISTS "Project admin manages service_orders" ON public.service_orders;
CREATE POLICY "Project admin manages service_orders"
  ON public.service_orders
  FOR ALL
  TO authenticated
  USING (
    public.has_agency_role('project_admin')
    OR public.has_agency_role('creative_admin')
    OR public.has_agency_role('marketing_admin')
  )
  WITH CHECK (
    public.has_agency_role('project_admin')
    OR public.has_agency_role('creative_admin')
    OR public.has_agency_role('marketing_admin')
  );

-- 6. Specialist Bookings Table (Option B: Book a Specialist)
CREATE TABLE IF NOT EXISTS public.specialist_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code TEXT UNIQUE NOT NULL,
  client_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  client_email TEXT NOT NULL,
  client_phone TEXT,
  company_name TEXT,
  specialist_id TEXT NOT NULL,
  specialist_name TEXT NOT NULL,
  specialist_department TEXT NOT NULL,
  specialist_email TEXT NOT NULL,
  consultation_type TEXT NOT NULL,
  preferred_date TEXT NOT NULL,
  preferred_time TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC+6 (Bangladesh Standard Time)',
  meeting_details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (
    status IN ('Pending', 'Confirmed', 'Completed', 'Cancelled')
  ),
  admin_notes TEXT,
  meeting_link TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.specialist_bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can submit a specialist booking" ON public.specialist_bookings;
CREATE POLICY "Anyone can submit a specialist booking"
  ON public.specialist_bookings
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Clients view own specialist bookings" ON public.specialist_bookings;
CREATE POLICY "Clients view own specialist bookings"
  ON public.specialist_bookings
  FOR SELECT
  TO authenticated
  USING (
    client_user_id = auth.uid()
    OR lower(client_email) = lower(coalesce(auth.jwt()->>'email', ''))
    OR public.is_agency_admin()
  );

DROP POLICY IF EXISTS "Agency admins manage specialist bookings" ON public.specialist_bookings;
CREATE POLICY "Agency admins manage specialist bookings"
  ON public.specialist_bookings
  FOR ALL
  TO authenticated
  USING (public.is_agency_admin())
  WITH CHECK (public.is_agency_admin());

-- 7. NITROX Robot Assistant Knowledge Base Table
CREATE TABLE IF NOT EXISTS public.robot_knowledge_base (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  action_label TEXT,
  action_href TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.robot_knowledge_base ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published robot knowledge" ON public.robot_knowledge_base;
CREATE POLICY "Public read published robot knowledge"
  ON public.robot_knowledge_base
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_agency_admin());

DROP POLICY IF EXISTS "Agency admins manage robot knowledge" ON public.robot_knowledge_base;
CREATE POLICY "Agency admins manage robot knowledge"
  ON public.robot_knowledge_base
  FOR ALL
  TO authenticated
  USING (public.is_agency_admin())
  WITH CHECK (public.is_agency_admin());

-- 8. Automatically link the 4 official team accounts in auth.users -> public.agency_admin_roles
DO $$
DECLARE
  u RECORD;
BEGIN
  FOR u IN
    SELECT id, lower(email) AS email
    FROM auth.users
    WHERE lower(email) IN (
      'jmmadhusudhuoncz@gmail.com',
      'jsjiboncb@gmail.com',
      'shishir.chondro909@gmail.com',
      'mdbayazidbostame@gmail.com'
    )
  LOOP
    IF u.email = 'jmmadhusudhuoncz@gmail.com' THEN
      INSERT INTO public.agency_admin_roles (user_id, email, role, full_name, is_active)
      VALUES (u.id, u.email, 'super_admin', 'Mr. Madhu Sudhuon Barman', true)
      ON CONFLICT (user_id) DO UPDATE
      SET role = 'super_admin', full_name = 'Mr. Madhu Sudhuon Barman', is_active = true, updated_at = now();
    ELSIF u.email = 'jsjiboncb@gmail.com' THEN
      INSERT INTO public.agency_admin_roles (user_id, email, role, full_name, is_active)
      VALUES (u.id, u.email, 'creative_admin', 'Mr. Jibon Barman', true)
      ON CONFLICT (user_id) DO UPDATE
      SET role = 'creative_admin', full_name = 'Mr. Jibon Barman', is_active = true, updated_at = now();
    ELSIF u.email = 'shishir.chondro909@gmail.com' THEN
      INSERT INTO public.agency_admin_roles (user_id, email, role, full_name, is_active)
      VALUES (u.id, u.email, 'marketing_admin', 'Mr. Rocky Chondor Dash', true)
      ON CONFLICT (user_id) DO UPDATE
      SET role = 'marketing_admin', full_name = 'Mr. Rocky Chondor Dash', is_active = true, updated_at = now();
    ELSIF u.email = 'mdbayazidbostame@gmail.com' THEN
      INSERT INTO public.agency_admin_roles (user_id, email, role, full_name, is_active)
      VALUES (u.id, u.email, 'project_admin', 'MD Bayazid Bostame', true)
      ON CONFLICT (user_id) DO UPDATE
      SET role = 'project_admin', full_name = 'MD Bayazid Bostame', is_active = true, updated_at = now();
    END IF;
  END LOOP;
END $$;
