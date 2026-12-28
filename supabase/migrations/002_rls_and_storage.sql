-- NITROX Technology — Row Level Security & Storage Policies
-- Migration: 002_rls_and_storage.sql

-- Database-verified authorization helper functions (never rely on user_metadata)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.is_active = true
      AND ur.role IN ('super_admin', 'admin', 'editor', 'reviewer')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.is_active = true
      AND ur.role = 'super_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_cms()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.is_active = true
      AND ur.role IN ('super_admin', 'admin', 'editor')
  );
$$;

-- Enable RLS across all exposed public tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.navigation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_library ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_studies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_openings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faq_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enquiry_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE POLICY "Users read own profile or admins read all"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- USER ROLES
CREATE POLICY "Users view own role or admins view all"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Only super admins insert roles"
  ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Only super admins update roles"
  ON public.user_roles FOR UPDATE TO authenticated
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Only super admins delete roles"
  ON public.user_roles FOR DELETE TO authenticated
  USING (public.is_super_admin());

-- SITE SETTINGS
CREATE POLICY "Public read site settings"
  ON public.site_settings FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins modify site settings"
  ON public.site_settings FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.is_active = true AND ur.role IN ('super_admin', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.is_active = true AND ur.role IN ('super_admin', 'admin')
    )
  );

-- PUBLIC CMS TABLES
CREATE POLICY "Public read published navigation" ON public.navigation_items
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage navigation" ON public.navigation_items
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published pages" ON public.pages
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage pages" ON public.pages
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published page sections" ON public.page_sections
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage page sections" ON public.page_sections
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published service categories" ON public.service_categories
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage service categories" ON public.service_categories
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published services" ON public.services
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage services" ON public.services
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published departments" ON public.departments
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage departments" ON public.departments
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published project categories" ON public.project_categories
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage project categories" ON public.project_categories
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published projects" ON public.projects
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage projects" ON public.projects
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read images of published projects" ON public.project_images
  FOR SELECT TO anon, authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.projects p WHERE p.id = project_images.project_id AND p.is_published = true
    )
  );
CREATE POLICY "Admins manage project images" ON public.project_images
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

-- DIGITAL ASSET LIBRARY & PROJECT ASSETS
CREATE POLICY "Public read only explicitly public assets" ON public.asset_library
  FOR SELECT TO anon, authenticated
  USING ((visibility = 'public' AND allow_public_download = true) OR public.is_admin());
CREATE POLICY "Admins manage asset library" ON public.asset_library
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read public project asset links" ON public.project_assets
  FOR SELECT TO anon, authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.asset_library a
      WHERE a.id = project_assets.asset_id AND a.visibility = 'public' AND a.allow_public_download = true
    )
  );
CREATE POLICY "Admins manage project asset links" ON public.project_assets
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

-- APP RELEASES
CREATE POLICY "Public read published public app releases" ON public.app_releases
  FOR SELECT TO anon, authenticated
  USING ((is_published = true AND allow_public_download = true) OR public.is_admin());
CREATE POLICY "Admins manage app releases" ON public.app_releases
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

-- CASE STUDIES, TEAM, JOB OPENINGS, PRICING, TESTIMONIALS, FAQS
CREATE POLICY "Public read published case studies" ON public.case_studies
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage case studies" ON public.case_studies
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published team members" ON public.team_members
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage team members" ON public.team_members
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published job openings" ON public.job_openings
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage job openings" ON public.job_openings
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published pricing plans" ON public.pricing_plans
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage pricing plans" ON public.pricing_plans
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published testimonials" ON public.testimonials
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage testimonials" ON public.testimonials
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published faq categories" ON public.faq_categories
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage faq categories" ON public.faq_categories
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

CREATE POLICY "Public read published faqs" ON public.faqs
  FOR SELECT TO anon, authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage faqs" ON public.faqs
  FOR ALL TO authenticated USING (public.can_manage_cms()) WITH CHECK (public.can_manage_cms());

-- PRIVATE SUBMISSIONS: CONTACT ENQUIRIES & JOB APPLICATIONS
CREATE POLICY "Public submit contact enquiries" ON public.contact_enquiries
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    char_length(trim(name)) >= 2
    AND char_length(trim(email)) >= 5
    AND char_length(trim(message)) >= 10
    AND status = 'new'
  );
CREATE POLICY "Admins read contact enquiries" ON public.contact_enquiries
  FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admins update contact enquiries" ON public.contact_enquiries
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admins delete contact enquiries" ON public.contact_enquiries
  FOR DELETE TO authenticated USING (public.can_manage_cms());

CREATE POLICY "Public submit enquiry attachments" ON public.enquiry_attachments
  FOR INSERT TO anon, authenticated
  WITH CHECK (char_length(trim(file_name)) > 0 AND file_size_bytes > 0 AND file_size_bytes <= 15728640);
CREATE POLICY "Admins read enquiry attachments" ON public.enquiry_attachments
  FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admins delete enquiry attachments" ON public.enquiry_attachments
  FOR DELETE TO authenticated USING (public.can_manage_cms());

CREATE POLICY "Public submit job applications" ON public.job_applications
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    char_length(trim(applicant_name)) >= 2
    AND char_length(trim(applicant_email)) >= 5
    AND status = 'new'
  );
CREATE POLICY "Admins read job applications" ON public.job_applications
  FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admins update job applications" ON public.job_applications
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admins delete job applications" ON public.job_applications
  FOR DELETE TO authenticated USING (public.can_manage_cms());

-- ACTIVITY LOGS
CREATE POLICY "Admins read activity logs" ON public.activity_logs
  FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admins insert activity logs" ON public.activity_logs
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

-- STORAGE BUCKETS (6 Purpose-Specific Buckets; Private by Default except public-assets)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES
  ('public-assets', 'public-assets', true, 26214400),
  ('private-attachments', 'private-attachments', false, 15728640),
  ('project-assets', 'project-assets', false, 104857600),
  ('application-releases', 'application-releases', false, 209715200),
  ('design-library', 'design-library', false, 52428800),
  ('model-library', 'model-library', false, 104857600)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit;

-- Public bucket policies (public-assets)
CREATE POLICY "Public read public-assets" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'public-assets');
CREATE POLICY "Admins manage public-assets" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'public-assets' AND public.can_manage_cms())
  WITH CHECK (bucket_id = 'public-assets' AND public.can_manage_cms());

-- Private intake bucket policies (private-attachments)
CREATE POLICY "Public upload intake files" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    bucket_id = 'private-attachments'
    AND (name LIKE 'enquiries/%' OR name LIKE 'applications/%')
  );
CREATE POLICY "Admins read private-attachments" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'private-attachments' AND public.is_admin());
CREATE POLICY "Admins delete private-attachments" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'private-attachments' AND public.can_manage_cms());

-- Protected studio buckets (project-assets, application-releases, design-library, model-library)
CREATE POLICY "Admins manage protected studio buckets" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id IN ('project-assets', 'application-releases', 'design-library', 'model-library')
    AND public.can_manage_cms()
  )
  WITH CHECK (
    bucket_id IN ('project-assets', 'application-releases', 'design-library', 'model-library')
    AND public.can_manage_cms()
  );

-- Allow public signed/authorized reads ONLY for assets explicitly marked public in asset_library / app_releases
CREATE POLICY "Authorized read for public project assets or releases" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR (
      bucket_id = 'project-assets' AND EXISTS (
        SELECT 1 FROM public.asset_library a
        WHERE a.storage_path = storage.objects.name AND a.visibility = 'public' AND a.allow_public_download = true
      )
    )
    OR (
      bucket_id = 'application-releases' AND EXISTS (
        SELECT 1 FROM public.app_releases r
        WHERE (r.apk_storage_path = storage.objects.name OR r.aab_storage_path = storage.objects.name)
          AND r.is_published = true AND r.allow_public_download = true
      )
    )
  );
