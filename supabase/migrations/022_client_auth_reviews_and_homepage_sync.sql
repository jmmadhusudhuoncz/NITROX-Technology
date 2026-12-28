-- =============================================================================
-- MIGRATION 022: AUTHENTICATED CLIENT ORDERS, COMPLETED-ORDER REVIEWS,
--                MEDIA SANITIZATION & HOMEPAGE SYNC HARDENING
-- =============================================================================
-- Non-destructive, idempotent security and synchronization migration.
-- Preserves all 4 existing admin accounts & RBAC isolation:
--   - super_admin     (jmmadhusudhuoncz@gmail.com)
--   - creative_admin  (jsjiboncb@gmail.com)
--   - marketing_admin (shishir.chondro909@gmail.com)
--   - project_admin   (mdbayazidbostame@gmail.com)
--
-- What this migration enforces at the database layer:
--   1. Authenticated client order creation & strict owner-scoped RLS on
--      `service_orders`, `specialist_bookings`, and `order_messages`.
--   2. Safe client update guard trigger on `service_orders` so clients can
--      accept/reject quotations or cancel their own orders, while blocking any
--      tampering with order price, assignment, or admin status (`Completed`).
--   3. Completed-order verification on `testimonials` INSERT (`is_published = false`
--      and authenticated client has a `Completed` order, unless `is_super_admin()`).
--   4. Validated public contact inquiry INSERT (`contact_enquiries` — Super Admin
--      exclusive SELECT/UPDATE/DELETE).
--   5. Replaces leftover external `images.unsplash.com` placeholder URLs in live
--      CMS/media tables with local verified WebP assets and updates
--      `nitrox_schema_capabilities` to `022`.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ENSURE SAFE CLIENT/ORDER STATUS VALUES & SUPPORTING COLUMNS
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_orders'
  ) THEN
    ALTER TABLE public.service_orders
      DROP CONSTRAINT IF EXISTS service_orders_status_check;

    ALTER TABLE public.service_orders
      ADD CONSTRAINT service_orders_status_check CHECK (
        lower(trim(coalesce(status, 'submitted'))) IN (
          'submitted',
          'pending',
          'reviewing',
          'quotation_sent',
          'accepted',
          'in_progress',
          'under_review',
          'completed',
          'rejected',
          'cancelled'
        )
      );
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'testimonials'
  ) THEN
    ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS order_code text;
    ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS client_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. AUTHENTICATED CLIENT RLS ON service_orders, specialist_bookings, order_messages
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_orders'
  ) THEN
    DROP POLICY IF EXISTS "Authenticated or public create service_orders" ON public.service_orders;
    DROP POLICY IF EXISTS "rbac_service_orders_public_insert" ON public.service_orders;
    DROP POLICY IF EXISTS "sync022_service_orders_authenticated_insert" ON public.service_orders;

    CREATE POLICY "sync022_service_orders_authenticated_insert"
      ON public.service_orders FOR INSERT
      TO authenticated
      WITH CHECK (
        auth.uid() IS NOT NULL
        AND client_user_id = auth.uid()
        AND char_length(trim(coalesce(client_name, ''))) >= 2
        AND char_length(trim(coalesce(client_email, ''))) >= 5
        AND position('@' in trim(client_email)) > 1
        AND char_length(trim(coalesce(project_title, ''))) >= 2
        AND lower(trim(coalesce(status, 'submitted'))) IN ('submitted', 'pending')
        AND lower(trim(coalesce(order_status, 'Pending'))) = 'pending'
        AND lower(trim(coalesce(quotation_status, 'pending'))) = 'pending'
      );

    DROP POLICY IF EXISTS "Clients read own service_orders" ON public.service_orders;
    DROP POLICY IF EXISTS "rbac_service_orders_select" ON public.service_orders;
    DROP POLICY IF EXISTS "sync022_service_orders_select" ON public.service_orders;

    CREATE POLICY "sync022_service_orders_select"
      ON public.service_orders FOR SELECT
      TO authenticated
      USING (
        public.is_super_admin()
        OR client_user_id = auth.uid()
        OR (
          lower(trim(client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
          AND coalesce(auth.jwt() ->> 'email', '') <> ''
        )
        OR public.is_order_assigned_to_current_admin(id)
      );

    DROP POLICY IF EXISTS "Clients update own quotation response" ON public.service_orders;
    DROP POLICY IF EXISTS "rbac_service_orders_update" ON public.service_orders;
    DROP POLICY IF EXISTS "sync022_service_orders_update" ON public.service_orders;

    CREATE POLICY "sync022_service_orders_update"
      ON public.service_orders FOR UPDATE
      TO authenticated
      USING (
        public.is_super_admin()
        OR public.is_order_assigned_to_current_admin(id)
        OR client_user_id = auth.uid()
        OR (
          lower(trim(client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
          AND coalesce(auth.jwt() ->> 'email', '') <> ''
        )
      )
      WITH CHECK (
        public.is_super_admin()
        OR public.is_order_assigned_to_current_admin(id)
        OR client_user_id = auth.uid()
        OR (
          lower(trim(client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
          AND coalesce(auth.jwt() ->> 'email', '') <> ''
        )
      );
  END IF;
END $$;

-- Guard trigger: clients can accept/reject quotations or cancel own orders,
-- never self-promote order status to Completed or alter pricing/admin assignment.
CREATE OR REPLACE FUNCTION public.protect_client_service_order_updates()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_nitrox_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.order_code IS DISTINCT FROM OLD.order_code
    OR NEW.client_user_id IS DISTINCT FROM OLD.client_user_id
    OR NEW.client_email IS DISTINCT FROM OLD.client_email
    OR NEW.quotation_amount IS DISTINCT FROM OLD.quotation_amount
    OR NEW.quotation_currency IS DISTINCT FROM OLD.quotation_currency
    OR NEW.quotation_notes IS DISTINCT FROM OLD.quotation_notes
    OR NEW.progress_percent IS DISTINCT FROM OLD.progress_percent
    OR NEW.assigned_admin_role IS DISTINCT FROM OLD.assigned_admin_role
    OR NEW.internal_admin_notes IS DISTINCT FROM OLD.internal_admin_notes
  THEN
    RAISE EXCEPTION 'Permission denied: Client updates cannot alter quotation amounts, progress, or admin assignment.';
  END IF;

  IF lower(trim(coalesce(NEW.status, ''))) = 'completed'
    OR lower(trim(coalesce(NEW.order_status, ''))) = 'completed'
  THEN
    RAISE EXCEPTION 'Permission denied: Only an authorized NITROX admin can mark an order Completed.';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_orders'
  ) THEN
    DROP TRIGGER IF EXISTS trg_protect_client_service_order_updates ON public.service_orders;
    CREATE TRIGGER trg_protect_client_service_order_updates
      BEFORE UPDATE ON public.service_orders
      FOR EACH ROW
      EXECUTE FUNCTION public.protect_client_service_order_updates();
  END IF;
END $$;

-- Specialist Bookings: require authenticated client_user_id = auth.uid() on INSERT
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'specialist_bookings'
  ) THEN
    DROP POLICY IF EXISTS "Anyone can submit a specialist booking" ON public.specialist_bookings;
    DROP POLICY IF EXISTS "rbac_specialist_bookings_public_insert" ON public.specialist_bookings;
    DROP POLICY IF EXISTS "sync022_specialist_bookings_authenticated_insert" ON public.specialist_bookings;

    CREATE POLICY "sync022_specialist_bookings_authenticated_insert"
      ON public.specialist_bookings FOR INSERT
      TO authenticated
      WITH CHECK (
        auth.uid() IS NOT NULL
        AND client_user_id = auth.uid()
        AND char_length(trim(coalesce(client_name, ''))) >= 2
        AND char_length(trim(coalesce(client_email, ''))) >= 5
        AND position('@' in trim(client_email)) > 1
        AND lower(trim(coalesce(status, 'Pending'))) = 'pending'
      );
  END IF;
END $$;

-- Order Messages: enforce non-empty body and authenticated participant sender
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'order_messages'
  ) THEN
    DROP POLICY IF EXISTS "Order participants insert order_messages" ON public.order_messages;
    DROP POLICY IF EXISTS "rbac_order_messages_insert" ON public.order_messages;
    DROP POLICY IF EXISTS "sync022_order_messages_insert" ON public.order_messages;

    CREATE POLICY "sync022_order_messages_insert"
      ON public.order_messages FOR INSERT
      TO authenticated
      WITH CHECK (
        auth.uid() IS NOT NULL
        AND char_length(trim(coalesce(message, ''))) >= 1
        AND (
          public.is_super_admin()
          OR (
            sender_role = 'admin'
            AND public.is_order_assigned_to_current_admin(order_id)
          )
          OR (
            sender_role = 'client'
            AND (sender_user_id IS NULL OR sender_user_id = auth.uid())
            AND EXISTS (
              SELECT 1 FROM public.service_orders so
              WHERE so.id = order_messages.order_id
                AND (
                  so.client_user_id = auth.uid()
                  OR (
                    lower(trim(so.client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
                    AND coalesce(auth.jwt() ->> 'email', '') <> ''
                  )
                )
            )
          )
        )
      );
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. VERIFIED COMPLETED-ORDER REVIEWS (testimonials) & contact_enquiries
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'testimonials'
  ) THEN
    DROP POLICY IF EXISTS "sync021_testimonials_public_submit" ON public.testimonials;
    DROP POLICY IF EXISTS "sync022_testimonials_verified_client_insert" ON public.testimonials;

    CREATE POLICY "sync022_testimonials_verified_client_insert"
      ON public.testimonials FOR INSERT
      TO authenticated
      WITH CHECK (
        public.is_super_admin()
        OR (
          auth.uid() IS NOT NULL
          AND is_published = false
          AND is_featured = false
          AND char_length(trim(coalesce(quote, ''))) >= 5
          AND (client_user_id IS NULL OR client_user_id = auth.uid())
          AND EXISTS (
            SELECT 1 FROM public.service_orders so
            WHERE (
              so.client_user_id = auth.uid()
              OR (
                lower(trim(so.client_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
                AND coalesce(auth.jwt() ->> 'email', '') <> ''
              )
            )
            AND (
              lower(trim(coalesce(so.status, ''))) = 'completed'
              OR lower(trim(coalesce(so.order_status, ''))) = 'completed'
            )
          )
        )
      );
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'contact_enquiries'
  ) THEN
    DROP POLICY IF EXISTS "sync021_contact_enquiries_public_insert" ON public.contact_enquiries;
    DROP POLICY IF EXISTS "rls_contact_enquiries_public_insert" ON public.contact_enquiries;
    DROP POLICY IF EXISTS "sync022_contact_enquiries_public_insert" ON public.contact_enquiries;

    CREATE POLICY "sync022_contact_enquiries_public_insert"
      ON public.contact_enquiries FOR INSERT
      TO anon, authenticated
      WITH CHECK (
        char_length(trim(coalesce(name, ''))) >= 2
        AND char_length(trim(coalesce(email, ''))) >= 5
        AND position('@' in trim(email)) > 1
        AND char_length(trim(coalesce(message, ''))) >= 5
        AND lower(trim(coalesce(status, 'new'))) = 'new'
      );
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. CLEAN UP ANY EXTERNAL UNSPLASH PLACEHOLDER MEDIA URLS IN LIVE TABLES
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'website_section_media'
  ) THEN
    UPDATE public.website_section_media
    SET
      media_url = '/assets/optimized/showcase/about_nitrox_lab_1796383191581.webp',
      mobile_media_url = COALESCE(mobile_media_url, '/assets/optimized/showcase/about_nitrox_lab_1796383191581.webp'),
      thumbnail_url = '/assets/optimized/showcase/about_nitrox_lab_1796383191581.webp',
      updated_at = now()
    WHERE media_url ILIKE '%images.unsplash.com%';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'asset_library'
  ) THEN
    UPDATE public.asset_library
    SET
      file_url = '/assets/optimized/showcase/about_nitrox_lab_1796383191581.webp',
      public_url = '/assets/optimized/showcase/about_nitrox_lab_1796383191581.webp',
      updated_at = now()
    WHERE coalesce(file_url, '') ILIKE '%images.unsplash.com%'
       OR coalesce(public_url, '') ILIKE '%images.unsplash.com%';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'services'
  ) THEN
    UPDATE public.services
    SET
      cover_image = '/assets/optimized/showcase/about_nitrox_lab_1796383191581.webp',
      updated_at = now()
    WHERE coalesce(cover_image, '') ILIKE '%images.unsplash.com%';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'projects'
  ) THEN
    UPDATE public.projects
    SET
      cover_image = '/assets/optimized/showcase/nitrox_studio_preview_5061817165481.webp',
      updated_at = now()
    WHERE coalesce(cover_image, '') ILIKE '%images.unsplash.com%';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'team_members'
  ) THEN
    UPDATE public.team_members
    SET department = '3D, Game Development & UI/UX Design', updated_at = now()
    WHERE (lower(coalesce(name, full_name, '')) LIKE '%jibon%' OR lower(coalesce(specialist_slug, '')) = 'jibon')
      AND coalesce(department, 'Programming & SEO') IN ('Programming & SEO', 'NITROX Technology', '');

    UPDATE public.team_members
    SET department = 'Marketing & Graphic Design', updated_at = now()
    WHERE (lower(coalesce(name, full_name, '')) LIKE '%rocky%' OR lower(coalesce(specialist_slug, '')) = 'rocky')
      AND coalesce(department, 'Programming & SEO') IN ('Programming & SEO', 'NITROX Technology', '');

    UPDATE public.team_members
    SET department = 'Project Management & Cybersecurity', updated_at = now()
    WHERE (lower(coalesce(name, full_name, '')) LIKE '%bayazid%' OR lower(coalesce(specialist_slug, '')) = 'bayazid')
      AND coalesce(department, 'Programming & SEO') IN ('Programming & SEO', 'NITROX Technology', '');
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. LOCK OFFICIAL NITROX PALETTE & UPDATE SCHEMA CAPABILITY RECORD (022)
-- -----------------------------------------------------------------------------
INSERT INTO public.site_settings (setting_key, setting_value, is_public, updated_at)
VALUES (
  'nitrox_schema_capabilities',
  jsonb_build_object(
    'migration_version', '022',
    'client_auth_required_for_orders', true,
    'completed_order_required_for_reviews', true,
    'homepage_sections_count', 7,
    'website_section_media', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'website_section_media'),
    'site_video_animations', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'site_video_animations'),
    'service_orders', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'service_orders'),
    'specialist_bookings', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'specialist_bookings'),
    'order_messages', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_messages'),
    'order_deliverables', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_deliverables'),
    'quotations', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'quotations'),
    'department_tasks', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'department_tasks'),
    'admin_role_allowlist', EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'admin_role_allowlist')
  ),
  true,
  now()
)
ON CONFLICT (setting_key) DO UPDATE
SET
  setting_value = EXCLUDED.setting_value,
  is_public = true,
  updated_at = now();

COMMIT;
