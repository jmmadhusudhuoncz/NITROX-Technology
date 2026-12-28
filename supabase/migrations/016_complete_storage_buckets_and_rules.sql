-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 016: COMPLETE STORAGE BUCKETS & SECURITY RULES
-- Provisions public & private Supabase Storage buckets with strict file size
-- caps, MIME type allowlists, path-traversal protection, and RLS policies.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. PROVISION & HARDEN PUBLIC AND PRIVATE STORAGE BUCKETS
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'website-media',
    'website-media',
    true,
    26214400, -- 25 MB
    ARRAY[
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'image/svg+xml',
      'video/mp4',
      'video/webm',
      'application/pdf'
    ]
  ),
  (
    'public-assets',
    'public-assets',
    true,
    26214400, -- 25 MB
    ARRAY[
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'image/svg+xml',
      'video/mp4',
      'video/webm',
      'application/pdf'
    ]
  ),
  (
    'project-covers',
    'project-covers',
    true,
    15728640, -- 15 MB
    ARRAY['image/png', 'image/jpeg', 'image/webp']
  ),
  (
    'project-gallery',
    'project-gallery',
    true,
    26214400, -- 25 MB
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']
  ),
  (
    'project-videos',
    'project-videos',
    true,
    104857600, -- 100 MB
    ARRAY['video/mp4', 'video/webm']
  ),
  (
    'enquiry-attachments',
    'enquiry-attachments',
    false,
    15728640, -- 15 MB
    ARRAY[
      'application/pdf',
      'application/zip',
      'application/x-zip-compressed',
      'image/png',
      'image/jpeg',
      'image/webp',
      'text/plain',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
  ),
  (
    'private-attachments',
    'private-attachments',
    false,
    15728640, -- 15 MB
    ARRAY[
      'application/pdf',
      'application/zip',
      'application/x-zip-compressed',
      'image/png',
      'image/jpeg',
      'image/webp',
      'text/plain',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
  ),
  (
    'career-resumes',
    'career-resumes',
    false,
    10485760, -- 10 MB
    ARRAY[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
  ),
  (
    'private-documents',
    'private-documents',
    false,
    26214400, -- 25 MB
    ARRAY[
      'application/pdf',
      'application/zip',
      'image/png',
      'image/jpeg',
      'image/webp',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- 2. STORAGE.OBJECTS RLS POLICIES — PUBLIC BUCKETS
--    - Public read only (no anonymous upload/update/delete)
--    - Verified NITROX Admins manage all operations
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "nitrox_public_buckets_read" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (
    bucket_id IN (
      'website-media',
      'public-assets',
      'project-covers',
      'project-gallery',
      'project-videos'
    )
  );

DROP POLICY IF EXISTS "nitrox_public_buckets_admin_write" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_admin_write"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN (
      'website-media',
      'public-assets',
      'project-covers',
      'project-gallery',
      'project-videos'
    )
    AND name NOT LIKE '%..%'
    AND public.is_nitrox_admin()
  );

DROP POLICY IF EXISTS "nitrox_public_buckets_admin_update" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN (
      'website-media',
      'public-assets',
      'project-covers',
      'project-gallery',
      'project-videos'
    )
    AND public.is_nitrox_admin()
  )
  WITH CHECK (
    bucket_id IN (
      'website-media',
      'public-assets',
      'project-covers',
      'project-gallery',
      'project-videos'
    )
    AND name NOT LIKE '%..%'
    AND public.is_nitrox_admin()
  );

DROP POLICY IF EXISTS "nitrox_public_buckets_admin_delete" ON storage.objects;
CREATE POLICY "nitrox_public_buckets_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id IN (
      'website-media',
      'public-assets',
      'project-covers',
      'project-gallery',
      'project-videos'
    )
    AND public.is_nitrox_admin()
  );

-- -----------------------------------------------------------------------------
-- 3. STORAGE.OBJECTS RLS POLICIES — PRIVATE INTAKE BUCKETS
--    - Anonymous/authenticated intake uploads restricted to scoped prefixes
--    - Path traversal (`..`) explicitly blocked
--    - SELECT / UPDATE / DELETE restricted strictly to verified NITROX Admins
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "nitrox_enquiry_intake_upload" ON storage.objects;
CREATE POLICY "nitrox_enquiry_intake_upload"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    bucket_id IN ('enquiry-attachments', 'private-attachments')
    AND (name LIKE 'enquiries/%' OR name LIKE 'orders/%')
    AND name NOT LIKE '%..%'
  );

DROP POLICY IF EXISTS "nitrox_career_resume_intake_upload" ON storage.objects;
CREATE POLICY "nitrox_career_resume_intake_upload"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    bucket_id IN ('career-resumes', 'private-attachments')
    AND (name LIKE 'careers/%' OR name LIKE 'applications/%')
    AND name NOT LIKE '%..%'
  );

DROP POLICY IF EXISTS "nitrox_private_buckets_admin_read" ON storage.objects;
CREATE POLICY "nitrox_private_buckets_admin_read"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id IN (
      'enquiry-attachments',
      'private-attachments',
      'career-resumes',
      'private-documents'
    )
    AND public.is_nitrox_admin()
  );

DROP POLICY IF EXISTS "nitrox_private_buckets_admin_manage" ON storage.objects;
CREATE POLICY "nitrox_private_buckets_admin_manage"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id IN (
      'enquiry-attachments',
      'private-attachments',
      'career-resumes',
      'private-documents'
    )
    AND public.is_nitrox_admin()
  )
  WITH CHECK (
    bucket_id IN (
      'enquiry-attachments',
      'private-attachments',
      'career-resumes',
      'private-documents'
    )
    AND name NOT LIKE '%..%'
    AND public.is_nitrox_admin()
  );

COMMIT;
