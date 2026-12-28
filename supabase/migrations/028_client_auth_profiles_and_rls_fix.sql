-- =============================================================================
-- MIGRATION 028: CLIENT PROFILES, SELF-SIGNUP TRIGGER & ENQUIRY OWNERSHIP RLS
-- =============================================================================
-- Idempotent, non-destructive migration repairing client account persistence
-- while keeping all 4 existing NITROX Admin roles strictly isolated.
-- =============================================================================

BEGIN;

-- 1. Ensure public.profiles supports client contact metadata safely
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'profiles'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS company_name TEXT NOT NULL DEFAULT '';
    ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
    ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '';
  END IF;
END $$;

-- 2. Harden handle_new_user() trigger so signups never fail on duplicate email/profile conflicts
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := lower(trim(coalesce(NEW.email, '')));
  v_name TEXT := trim(coalesce(NEW.raw_user_meta_data->>'full_name', ''));
BEGIN
  IF v_email = '' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, company_name, phone)
  VALUES (
    NEW.id,
    v_email,
    v_name,
    trim(coalesce(NEW.raw_user_meta_data->>'company_name', '')),
    trim(coalesce(NEW.raw_user_meta_data->>'phone', ''))
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = COALESCE(NULLIF(public.profiles.email, ''), EXCLUDED.email),
    full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name),
    updated_at = timezone('utc', now());

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Never block Supabase Auth signup if a legacy profile row needs reconciliation
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Strengthen public.profiles RLS (self INSERT / SELECT / UPDATE, zero anonymous access)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own profile or admins read all" ON public.profiles;
DROP POLICY IF EXISTS "clients_read_own_profile_or_admin" ON public.profiles;
CREATE POLICY "clients_read_own_profile_or_admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_super_admin()
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "clients_insert_own_profile" ON public.profiles;
CREATE POLICY "clients_insert_own_profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    id = auth.uid()
    AND lower(trim(coalesce(email, ''))) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
  );

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
DROP POLICY IF EXISTS "clients_update_own_profile" ON public.profiles;
CREATE POLICY "clients_update_own_profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Prevent clients from tampering with immutable profile primary key or email via direct REST updates
CREATE OR REPLACE FUNCTION public.protect_profile_identity_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_super_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id OR lower(trim(coalesce(NEW.email, ''))) IS DISTINCT FROM lower(trim(coalesce(OLD.email, ''))) THEN
    RAISE EXCEPTION 'Permission denied: Profile ID and verified email cannot be altered directly.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_028_protect_profile_identity ON public.profiles;
CREATE TRIGGER trg_028_protect_profile_identity
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_identity_fields();

-- 4. Allow authenticated clients to view their own submitted contact_enquiries inside Client Portal
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'contact_enquiries'
  ) THEN
    ALTER TABLE public.contact_enquiries
      ADD COLUMN IF NOT EXISTS client_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

    DROP POLICY IF EXISTS "clients_read_own_contact_enquiries" ON public.contact_enquiries;
    CREATE POLICY "clients_read_own_contact_enquiries"
      ON public.contact_enquiries FOR SELECT
      TO authenticated
      USING (
        public.is_super_admin()
        OR client_user_id = auth.uid()
        OR (
          lower(trim(coalesce(email, ''))) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
          AND coalesce(auth.jwt() ->> 'email', '') <> ''
        )
      );
  END IF;
END $$;

COMMIT;
