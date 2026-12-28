-- =============================================================================
-- MIGRATION 023: PROMOTIONAL DISCOUNT CAMPAIGNS, SERVER-SYNCED COUNTDOWN &
--                SECURE SERVER-SIDE ORDER DISCOUNT PRICING
-- =============================================================================
-- Non-destructive, idempotent migration for NITROX Technology.
--
-- Security & Integrity Guarantees:
--   1. `public.promotional_campaigns` stores admin-managed discount events with
--      strict CHECK constraints (start_date < end_date, valid discount bounds).
--   2. Public visitors (`anon`, `authenticated`) can ONLY SELECT campaigns where
--      `status = 'published' AND is_active = true AND now() >= start_date AND now() < end_date`.
--      Expired, draft, inactive, or future-scheduled campaigns are never exposed publicly.
--   3. Only verified Main Super Admins (`public.is_super_admin()`) can INSERT,
--      UPDATE, DELETE, or view all drafts/expired campaigns.
--   4. `public.get_nitrox_server_time()` returns authoritative PostgreSQL UTC `now()`.
--   5. `public.deactivate_expired_campaigns()` atomically marks any past-due
--      campaign as `status = 'expired', is_active = false`.
--   6. `public.calculate_campaign_discount_price(...)` computes discount & final
--      amounts strictly on the server from database records.
--   7. `public.apply_campaign_discount_to_order()` BEFORE INSERT trigger on
--      `public.service_orders` strips any client-supplied discount numbers and
--      validates `campaign_id` strictly against active server-time campaigns.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. PROMOTIONAL CAMPAIGNS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.promotional_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) >= 2 AND char_length(title) <= 140),
  announcement_text text NOT NULL CHECK (char_length(trim(announcement_text)) >= 4 AND char_length(announcement_text) <= 280),
  description text,
  discount_type text NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value numeric(12, 2) NOT NULL CHECK (
    discount_value > 0
    AND (discount_type <> 'percentage' OR discount_value <= 95)
  ),
  currency text NOT NULL DEFAULT 'USD' CHECK (char_length(trim(currency)) BETWEEN 3 AND 6),
  applicable_service_ids text[] NOT NULL DEFAULT '{}'::text[],
  applicable_project_ids text[] NOT NULL DEFAULT '{}'::text[],
  banner_image_url text,
  start_date timestamptz NOT NULL,
  end_date timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'expired')),
  is_active boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promotional_campaigns_valid_window CHECK (end_date > start_date)
);

CREATE INDEX IF NOT EXISTS idx_promotional_campaigns_public_active
  ON public.promotional_campaigns (status, is_active, start_date, end_date, display_order);

CREATE INDEX IF NOT EXISTS idx_promotional_campaigns_display_order
  ON public.promotional_campaigns (display_order ASC, created_at DESC);

-- Auto-update `updated_at` and auto-mark expired campaigns on write
CREATE OR REPLACE FUNCTION public.enforce_promotional_campaign_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.title := trim(coalesce(NEW.title, ''));
  NEW.announcement_text := trim(coalesce(NEW.announcement_text, ''));
  NEW.currency := upper(trim(coalesce(NEW.currency, 'USD')));
  NEW.updated_at := now();

  IF NEW.end_date <= NEW.start_date THEN
    RAISE EXCEPTION 'Campaign end_date must be strictly after start_date';
  END IF;

  IF NEW.discount_type = 'percentage' AND (NEW.discount_value <= 0 OR NEW.discount_value > 95) THEN
    RAISE EXCEPTION 'Percentage discount must be between 0.01 and 95';
  END IF;

  IF NEW.discount_type = 'fixed' AND NEW.discount_value <= 0 THEN
    RAISE EXCEPTION 'Fixed discount value must be greater than 0';
  END IF;

  -- Never allow an already-expired campaign to stay active or published
  IF NEW.end_date <= now() THEN
    NEW.status := 'expired';
    NEW.is_active := false;
  END IF;

  -- Non-published campaigns cannot be active
  IF NEW.status <> 'published' THEN
    NEW.is_active := false;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_promotional_campaign_integrity ON public.promotional_campaigns;
CREATE TRIGGER trg_enforce_promotional_campaign_integrity
  BEFORE INSERT OR UPDATE ON public.promotional_campaigns
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_promotional_campaign_integrity();

-- -----------------------------------------------------------------------------
-- 2. ROW-LEVEL SECURITY (STRICT PUBLIC ACTIVE-ONLY READ + SUPER ADMIN WRITE)
-- -----------------------------------------------------------------------------
ALTER TABLE public.promotional_campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "promo_campaigns_public_read_active" ON public.promotional_campaigns;
CREATE POLICY "promo_campaigns_public_read_active"
  ON public.promotional_campaigns FOR SELECT
  TO anon, authenticated
  USING (
    status = 'published'
    AND is_active = true
    AND now() >= start_date
    AND now() < end_date
  );

DROP POLICY IF EXISTS "promo_campaigns_super_admin_select_all" ON public.promotional_campaigns;
CREATE POLICY "promo_campaigns_super_admin_select_all"
  ON public.promotional_campaigns FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "promo_campaigns_super_admin_insert" ON public.promotional_campaigns;
CREATE POLICY "promo_campaigns_super_admin_insert"
  ON public.promotional_campaigns FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "promo_campaigns_super_admin_update" ON public.promotional_campaigns;
CREATE POLICY "promo_campaigns_super_admin_update"
  ON public.promotional_campaigns FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "promo_campaigns_super_admin_delete" ON public.promotional_campaigns;
CREATE POLICY "promo_campaigns_super_admin_delete"
  ON public.promotional_campaigns FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- -----------------------------------------------------------------------------
-- 3. AUTHORITATIVE SERVER TIME, EXPIRATION & SECURE PRICING RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_nitrox_server_time()
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT now();
$$;

GRANT EXECUTE ON FUNCTION public.get_nitrox_server_time() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.deactivate_expired_campaigns()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  UPDATE public.promotional_campaigns
  SET
    status = 'expired',
    is_active = false,
    updated_at = now()
  WHERE end_date <= now()
    AND (is_active = true OR status <> 'expired');

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.deactivate_expired_campaigns() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.calculate_campaign_discount_price(
  p_campaign_id uuid,
  p_base_amount numeric,
  p_service_id text DEFAULT NULL,
  p_project_id text DEFAULT NULL
)
RETURNS TABLE (
  is_valid boolean,
  reason text,
  campaign_id uuid,
  campaign_title text,
  discount_type text,
  discount_value numeric,
  original_amount numeric,
  discount_amount numeric,
  final_amount numeric,
  server_time timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_campaign public.promotional_campaigns%ROWTYPE;
  v_base numeric := GREATEST(0, round(coalesce(p_base_amount, 0), 2));
  v_discount numeric := 0;
  v_final numeric := v_base;
  v_now timestamptz := now();
  v_has_service_scope boolean := false;
  v_has_project_scope boolean := false;
  v_service_match boolean := false;
  v_project_match boolean := false;
BEGIN
  SELECT * INTO v_campaign
  FROM public.promotional_campaigns
  WHERE id = p_campaign_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'Campaign not found', NULL::uuid, NULL::text, NULL::text, 0::numeric, v_base, 0::numeric, v_base, v_now;
    RETURN;
  END IF;

  IF v_campaign.status <> 'published' OR v_campaign.is_active IS NOT TRUE THEN
    RETURN QUERY SELECT false, 'Campaign is not active', v_campaign.id, v_campaign.title, v_campaign.discount_type, v_campaign.discount_value, v_base, 0::numeric, v_base, v_now;
    RETURN;
  END IF;

  IF v_now < v_campaign.start_date THEN
    RETURN QUERY SELECT false, 'Campaign has not started yet', v_campaign.id, v_campaign.title, v_campaign.discount_type, v_campaign.discount_value, v_base, 0::numeric, v_base, v_now;
    RETURN;
  END IF;

  IF v_now >= v_campaign.end_date THEN
    RETURN QUERY SELECT false, 'Campaign has expired', v_campaign.id, v_campaign.title, v_campaign.discount_type, v_campaign.discount_value, v_base, 0::numeric, v_base, v_now;
    RETURN;
  END IF;

  v_has_service_scope := coalesce(array_length(v_campaign.applicable_service_ids, 1), 0) > 0;
  v_has_project_scope := coalesce(array_length(v_campaign.applicable_project_ids, 1), 0) > 0;

  IF v_has_service_scope OR v_has_project_scope THEN
    v_service_match := p_service_id IS NOT NULL AND p_service_id = ANY(v_campaign.applicable_service_ids);
    v_project_match := p_project_id IS NOT NULL AND p_project_id = ANY(v_campaign.applicable_project_ids);
    IF NOT v_service_match AND NOT v_project_match THEN
      RETURN QUERY SELECT false, 'Campaign does not apply to the selected service or project', v_campaign.id, v_campaign.title, v_campaign.discount_type, v_campaign.discount_value, v_base, 0::numeric, v_base, v_now;
      RETURN;
    END IF;
  END IF;

  IF v_campaign.discount_type = 'percentage' THEN
    v_discount := round(v_base * (LEAST(95, GREATEST(0, v_campaign.discount_value)) / 100.0), 2);
  ELSE
    v_discount := LEAST(v_base, round(GREATEST(0, v_campaign.discount_value), 2));
  END IF;

  v_final := GREATEST(0, round(v_base - v_discount, 2));

  RETURN QUERY SELECT true, 'Applied', v_campaign.id, v_campaign.title, v_campaign.discount_type, v_campaign.discount_value, v_base, v_discount, v_final, v_now;
END;
$$;

GRANT EXECUTE ON FUNCTION public.calculate_campaign_discount_price(uuid, numeric, text, text) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. SERVICE_ORDERS SERVER-SIDE CAMPAIGN DISCOUNT STAMPING (NEVER TRUST CLIENT)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'service_orders'
  ) THEN
    ALTER TABLE public.service_orders ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES public.promotional_campaigns(id) ON DELETE SET NULL;
    ALTER TABLE public.service_orders ADD COLUMN IF NOT EXISTS campaign_title text;
    ALTER TABLE public.service_orders ADD COLUMN IF NOT EXISTS discount_type text;
    ALTER TABLE public.service_orders ADD COLUMN IF NOT EXISTS discount_value numeric(12, 2);
    ALTER TABLE public.service_orders ADD COLUMN IF NOT EXISTS discount_amount numeric(12, 2);
    ALTER TABLE public.service_orders ADD COLUMN IF NOT EXISTS final_amount numeric(12, 2);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.apply_campaign_discount_to_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_campaign public.promotional_campaigns%ROWTYPE;
  v_now timestamptz := now();
  v_has_service_scope boolean := false;
  v_has_project_scope boolean := false;
  v_matches boolean := true;
BEGIN
  -- Always strip any client-submitted discount math first
  IF NOT public.is_nitrox_admin() THEN
    NEW.campaign_title := NULL;
    NEW.discount_type := NULL;
    NEW.discount_value := NULL;
    NEW.discount_amount := NULL;
    NEW.final_amount := NULL;
  END IF;

  IF NEW.campaign_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_campaign
  FROM public.promotional_campaigns
  WHERE id = NEW.campaign_id;

  IF NOT FOUND
    OR v_campaign.status <> 'published'
    OR v_campaign.is_active IS NOT TRUE
    OR v_now < v_campaign.start_date
    OR v_now >= v_campaign.end_date
  THEN
    -- Automatically reject/clear expired or inactive campaign claims
    NEW.campaign_id := NULL;
    NEW.campaign_title := NULL;
    NEW.discount_type := NULL;
    NEW.discount_value := NULL;
    NEW.discount_amount := NULL;
    NEW.final_amount := NULL;
    RETURN NEW;
  END IF;

  v_has_service_scope := coalesce(array_length(v_campaign.applicable_service_ids, 1), 0) > 0;
  v_has_project_scope := coalesce(array_length(v_campaign.applicable_project_ids, 1), 0) > 0;

  IF v_has_service_scope OR v_has_project_scope THEN
    v_matches := (
      (NEW.service_id IS NOT NULL AND NEW.service_id::text = ANY(v_campaign.applicable_service_ids))
      OR (NEW.service_name IS NOT NULL AND NEW.service_name = ANY(v_campaign.applicable_service_ids))
      OR (NEW.demo_project_id IS NOT NULL AND NEW.demo_project_id::text = ANY(v_campaign.applicable_project_ids))
      OR (NEW.similar_project_name IS NOT NULL AND NEW.similar_project_name = ANY(v_campaign.applicable_project_ids))
    );
  END IF;

  IF NOT v_matches THEN
    NEW.campaign_id := NULL;
    NEW.campaign_title := NULL;
    NEW.discount_type := NULL;
    NEW.discount_value := NULL;
    NEW.discount_amount := NULL;
    NEW.final_amount := NULL;
    RETURN NEW;
  END IF;

  NEW.campaign_title := v_campaign.title;
  NEW.discount_type := v_campaign.discount_type;
  NEW.discount_value := v_campaign.discount_value;

  IF NEW.quotation_amount IS NOT NULL AND NEW.quotation_amount > 0 THEN
    IF v_campaign.discount_type = 'percentage' THEN
      NEW.discount_amount := round(NEW.quotation_amount * (LEAST(95, v_campaign.discount_value) / 100.0), 2);
    ELSE
      NEW.discount_amount := LEAST(NEW.quotation_amount, round(v_campaign.discount_value, 2));
    END IF;
    NEW.final_amount := GREATEST(0, round(NEW.quotation_amount - NEW.discount_amount, 2));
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
    DROP TRIGGER IF EXISTS trg_apply_campaign_discount_to_order ON public.service_orders;
    CREATE TRIGGER trg_apply_campaign_discount_to_order
      BEFORE INSERT ON public.service_orders
      FOR EACH ROW
      EXECUTE FUNCTION public.apply_campaign_discount_to_order();
  END IF;
END $$;

-- Enable Supabase Realtime on promotional_campaigns if publication exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.promotional_campaigns;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END IF;
END $$;

-- Update schema capabilities manifest in site_settings
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'site_settings'
      AND column_name = 'setting_key'
  ) THEN
    INSERT INTO public.site_settings (setting_key, setting_value)
    VALUES (
      'nitrox_schema_capabilities',
      jsonb_build_object(
        'version', '023',
        'promotional_campaigns', true,
        'website_section_media', true,
        'service_orders', true,
        'specialist_bookings', true
      )
    )
    ON CONFLICT (setting_key) DO UPDATE
    SET setting_value = coalesce(public.site_settings.setting_value, '{}'::jsonb)
      || jsonb_build_object('version', '023', 'promotional_campaigns', true);
  END IF;
END $$;

COMMIT;
