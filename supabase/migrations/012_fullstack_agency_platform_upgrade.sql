-- ============================================================================
-- NITROX TECHNOLOGY — FULL-STACK AGENCY PLATFORM UPGRADE MIGRATION (012)
-- Preserves all existing tables, records, 4 Admin accounts, and adds complete
-- schema support for normalized services, projects, orders, double-booking
-- prevention, verified order-code reviews, and strict 4-admin RBAC.
-- ============================================================================

-- 1. Normalized Lookup & Extension Tables (Non-Destructive IF NOT EXISTS)
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  lead_email TEXT,
  description TEXT,
  display_order INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_roles (
  email TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  role_code TEXT NOT NULL,
  department_name TEXT NOT NULL,
  is_super_admin BOOLEAN DEFAULT false,
  allowed_modules TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

INSERT INTO public.admin_roles (email, full_name, role_code, department_name, is_super_admin, allowed_modules)
VALUES
  ('jmmadhusudhuoncz@gmail.com', 'Mr. Madhu Sudhuon Barman', 'super_admin', 'Programmers & SEO', true, ARRAY['all']),
  ('jibonbarman310@gmail.com', 'Mr. Jibon Barman', 'creative_admin', '3D, Game & UI/UX Designer', false, ARRAY['dashboard','projects','services','demo_media_library','service_orders','bookings']),
  ('rockychondordash@gmail.com', 'Mr. Rocky Chondor Dash', 'marketing_admin', 'Marketing & Graphics', false, ARRAY['dashboard','services','reviews','inquiries','demo_media_library']),
  ('bostamebayazid@gmail.com', 'MD Bayazid Bostame', 'operations_admin', 'Project Management', false, ARRAY['dashboard','service_orders','bookings','inquiries','projects','reviews'])
ON CONFLICT (email) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  role_code = EXCLUDED.role_code,
  department_name = EXCLUDED.department_name,
  is_super_admin = EXCLUDED.is_super_admin,
  allowed_modules = EXCLUDED.allowed_modules;

CREATE TABLE IF NOT EXISTS public.project_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL DEFAULT 'image',
  media_url TEXT NOT NULL,
  caption TEXT,
  display_order INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.project_technologies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  technology_name TEXT NOT NULL,
  category TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.service_features (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID REFERENCES public.services(id) ON DELETE CASCADE,
  feature_label TEXT NOT NULL,
  is_optional_addon BOOLEAN DEFAULT false,
  display_order INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.service_pricing_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID REFERENCES public.services(id) ON DELETE CASCADE,
  tier_name TEXT NOT NULL DEFAULT 'Custom Quotation Request',
  pricing_mode TEXT NOT NULL DEFAULT 'custom_quote',
  delivery_estimate TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.service_orders(id) ON DELETE CASCADE,
  service_name TEXT NOT NULL,
  quantity INTEGER DEFAULT 1,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_customizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.service_orders(id) ON DELETE CASCADE,
  selected_features TEXT[] DEFAULT '{}',
  selected_addons TEXT[] DEFAULT '{}',
  custom_requirements TEXT,
  reference_links TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.service_orders(id) ON DELETE CASCADE,
  quoted_amount TEXT NOT NULL,
  currency TEXT DEFAULT 'USD',
  scope_breakdown TEXT,
  estimated_timeline TEXT,
  status TEXT DEFAULT 'pending',
  issued_by_email TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_email TEXT,
  recipient_user_id UUID,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_path TEXT,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Double-Booking Prevention Index on specialist_bookings
-- Prevents booking the same specialist at the same date and time when status is not Cancelled
CREATE UNIQUE INDEX IF NOT EXISTS idx_specialist_bookings_no_double_book
  ON public.specialist_bookings (LOWER(specialist_name), preferred_date, preferred_time)
  WHERE status NOT IN ('Cancelled', 'cancelled');

-- 3. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_service_orders_code ON public.service_orders (order_code);
CREATE INDEX IF NOT EXISTS idx_service_orders_client_email ON public.service_orders (LOWER(client_email));
CREATE INDEX IF NOT EXISTS idx_specialist_bookings_slot ON public.specialist_bookings (preferred_date, preferred_time);
CREATE INDEX IF NOT EXISTS idx_reviews_published ON public.reviews (is_published, display_order);

-- 4. Lock Official NITROX Brand Palette in site_settings
UPDATE public.site_settings
SET theme_config = jsonb_set(
  jsonb_set(
    COALESCE(theme_config, '{}'::jsonb),
    '{accent_color}',
    '"#164BFF"'
  ),
  '{accent_bright}',
  '"#B7FF00"'
)
WHERE TRUE;
