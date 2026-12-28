# NITROX Technology — Supabase Setup, Storage & Production Deployment Guide

## 1. Environment Variables

Configure these public browser variables in `.env.local` (for local development) and in your hosting platform (Netlify / Vercel / AI Studio Secrets):

```env
VITE_SUPABASE_URL=https://yoazcgwmbxsswtsyuhug.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

**Security Rule:** Never expose your Supabase `service_role` secret key in any `VITE_` environment variable or frontend source file.

---

## 2. Database Schema, RLS Policies & Storage Buckets

Run the three SQL migration files in **strict order** inside your Supabase Dashboard **SQL Editor**:

1. `supabase/migrations/001_initial_schema.sql` — Provisions all core normalized tables (`profiles`, `user_roles`, `site_settings`, `navigation_items`, `pages`, `page_sections`, `service_categories`, `services`, `departments`, `project_categories`, `projects`, `project_images`, `asset_library`, `project_assets`, `app_releases`, `case_studies`, `team_members`, `job_openings`, `job_applications`, `pricing_plans`, `testimonials`, `faq_categories`, `faqs`, `contact_enquiries`, `enquiry_attachments`, `activity_logs`).
2. `supabase/migrations/002_rls_and_storage.sql` — Enables Row Level Security on every table, defines `is_admin()`, `is_super_admin()`, and `can_manage_cms()` database-verified checks against `public.user_roles`, and provisions all **6 Storage buckets**:
   - `public-assets` (public read, admin write — website images & icons)
   - `private-attachments` (private — contact enquiry briefs & career CVs)
   - `project-assets` (private by default, signed URLs or explicit `allow_public_download` — source ZIP archives, engineering docs)
   - `application-releases` (private by default, signed URLs or explicit `allow_public_download` — APK & AAB Android packages)
   - `design-library` (private — UI/UX designs, screenshots, engineering diagrams)
   - `model-library` (private — `.glb`, `.gltf`, `.obj`, `.fbx`, `.stl` engineering assets)
3. `supabase/migrations/003_skills_demos_development.sql` — Extends `contact_enquiries` (`company`, `project_type`), expands `projects` status choices, adds `skill_categories`, `skills`, `development_sections`, and `demo_projects` with RLS policies, and seeds initial Navigation, Skill Categories, Personal Skills, Development Content, Known Projects, and Demo Concepts.
4. `supabase/migrations/004_orbit_tech_stack.sql` — Extends `skills` and `skill_categories` with 3D elliptical orbit parameters, custom `icon_url` support, `is_interest` separation, adds `orbit_stack_settings` with RLS policies, and seeds all 7 requested Orbit Tech Stack categories and technologies.

---

## 3. Initial Admin Account Provisioning (Public Registration Disabled)

Public administrator sign-up is disabled. To grant initial Super Admin access to `/studio`:

1. Open **Supabase Dashboard -> Authentication -> Users -> Add User** and create an administrator email and strong password.
2. Copy the created user's UUID from the `id` column.
3. Execute this SQL in the **Supabase SQL Editor** (replacing UUID and email):

```sql
INSERT INTO public.profiles (id, email, full_name)
VALUES ('YOUR-USER-UUID-HERE', 'admin@nitrox.tech', 'Chief Technology Officer')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role, is_active)
VALUES ('YOUR-USER-UUID-HERE', 'super_admin', true)
ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin', is_active = true;
```

4. Navigate to `/studio` (or click the subtle `X` link at the bottom of the public website footer) and sign in.

---

## 4. Production Deployment (Vercel / Netlify)

### Vercel
1. Connect your repository in Vercel (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` under **Project Settings -> Environment Variables**.
3. Ensure SPA routing rewrites all paths (`/*`) to `/index.html` via `vercel.json`.

### Netlify
1. Connect repository (`Build command: npm run build`, `Publish directory: dist`).
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in **Site Settings -> Environment Variables**.
3. Ensure `public/_redirects` (`/* /index.html 200`) is deployed so direct routes like `/studio`, `/development`, `/portfolio/slug`, and `/services/slug` resolve cleanly.

---

## 5. Verification Checklist

- [ ] All four SQL migrations (`001`, `002`, `003`, `004`) executed in order without errors
- [ ] All 6 storage buckets visible in **Supabase Storage**
- [ ] Initial `super_admin` linked in `public.user_roles`
- [ ] `site_settings` updated in **Studio -> Website Settings**
- [ ] Public intake forms (`/contact`, `/careers`) tested end-to-end against `contact_enquiries` and `job_applications`
