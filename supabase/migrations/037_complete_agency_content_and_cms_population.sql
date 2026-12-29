-- =============================================================================
-- NITROX TECHNOLOGY — MIGRATION 037: COMPLETE AGENCY CONTENT & CMS POPULATION
-- =============================================================================
-- Safe, idempotent, non-destructive content & schema population:
--   1. Adds `client_benefits` JSONB column on `public.services` (plus defensive
--      missing-column guards matching prior schema generations).
--   2. Splits any legacy combined `seo-digital-marketing` service record and
--      populates all 16 official NITROX Technology services (preserving any
--      existing Admin-uploaded cover_image / video_url values).
--   3. Populates all 15 Skill Categories (including Networking & Cloud
--      Infrastructure) and the 5 Networking & Cloud skills.
--   4. Populates all 4 official NITROX Technology Departments and 6 Agency FAQs
--      (updating legacy `/portal` tracking guidance to `/track`).
--   5. Merges default `website_content` CMS copy into `public.site_settings`
--      (`global_site_settings`) without overwriting Admin custom edits and
--      without altering `service_orders`, `specialist_bookings`,
--      `contact_enquiries`, or existing RLS policies.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. SERVICES SCHEMA GUARD & 16 OFFICIAL SERVICES POPULATION
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'services'
  ) THEN
    ALTER TABLE public.services
      ADD COLUMN IF NOT EXISTS category_id UUID,
      ADD COLUMN IF NOT EXISTS category_label TEXT,
      ADD COLUMN IF NOT EXISTS name TEXT,
      ADD COLUMN IF NOT EXISTS title TEXT,
      ADD COLUMN IF NOT EXISTS tagline TEXT,
      ADD COLUMN IF NOT EXISTS short_description TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS detailed_description TEXT,
      ADD COLUMN IF NOT EXISTS full_description TEXT,
      ADD COLUMN IF NOT EXISTS icon_name TEXT DEFAULT 'Code2',
      ADD COLUMN IF NOT EXISTS cover_image TEXT,
      ADD COLUMN IF NOT EXISTS video_url TEXT,
      ADD COLUMN IF NOT EXISTS starting_price TEXT,
      ADD COLUMN IF NOT EXISTS delivery_estimate TEXT,
      ADD COLUMN IF NOT EXISTS deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS features JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS client_benefits JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS project_examples JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS process_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS cta_label TEXT DEFAULT 'Order Service',
      ADD COLUMN IF NOT EXISTS cta_href TEXT DEFAULT '/order',
      ADD COLUMN IF NOT EXISTS display_order INT NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true;

    -- Remove legacy combined service slug now replaced by dedicated `digital-marketing` and `seo`
    DELETE FROM public.services WHERE slug = 'seo-digital-marketing';
  END IF;
END $$;

INSERT INTO public.services (
  category_label, name, title, slug, tagline,
  short_description, detailed_description, full_description,
  icon_name, deliverables, features, client_benefits,
  project_examples, starting_price, delivery_estimate,
  technologies, process_steps, cta_label, cta_href,
  display_order, is_featured, is_published
)
VALUES
  (
    'A. Development',
    'Frontend Development',
    'Frontend Development',
    'frontend-development',
    'Responsive React, TypeScript & Modern Web Interfaces',
    'Fast, accessible websites and web applications built with React, TypeScript, HTML5, CSS3, and Tailwind CSS.',
    'Led by Mr. Madhu Sudhuon Barman (Programming & SEO), our frontend builds focus on clean component architecture, snappy page loads, zero layout shift, and consistent behavior across desktop, tablet, and Android devices.',
    'Led by Mr. Madhu Sudhuon Barman (Programming & SEO), our frontend builds focus on clean component architecture, snappy page loads, zero layout shift, and consistent behavior across desktop, tablet, and Android devices.',
    'Layout',
    '["Custom Responsive Desktop, Tablet & Android Mobile UI","Modular React & TypeScript Component Architecture","Interactive Framer Motion & 3D Perspective Sections","Semantic HTML5, CSS3 & Accessibility Compliance"]'::jsonb,
    '["Custom Responsive Desktop, Tablet & Android Mobile UI","Modular React & TypeScript Component Architecture","Interactive Framer Motion & 3D Perspective Sections","Semantic HTML5, CSS3 & Accessibility Compliance"]'::jsonb,
    '["Faster page load times that keep visitors engaged on mobile and desktop","Clean, typed codebase that is straightforward for future teams to maintain","Consistent layouts with zero horizontal overflow across screen sizes"]'::jsonb,
    '["NITROX Technology Platform","VYRO Sports"]'::jsonb,
    'Custom Quotation Request',
    '1 – 3 Weeks',
    '["HTML5","CSS3","JavaScript","TypeScript","React","Vite","Tailwind CSS","Framer Motion"]'::jsonb,
    '[{"step":"01","title":"UI Architecture & Scope","description":"Structuring pages, responsive breakpoints, and reusable component tokens."},{"step":"02","title":"Frontend Build","description":"Developing clean TypeScript components with smooth, reduced-motion-safe motion."},{"step":"03","title":"QA & Production Deploy","description":"Testing across desktop and mobile viewports before launch."}]'::jsonb,
    'Order Service',
    '/order?service=Frontend+Development',
    1, true, true
  ),
  (
    'A. Development',
    'Backend Development',
    'Backend Development',
    'backend-development',
    'Secure REST APIs, Server Logic, Authentication & Microservices',
    'Dependable backend APIs, server-side workflows, webhook pipelines, and role-based authentication systems.',
    'We design structured backend APIs, server endpoints, webhook integrations, and role-gated authentication layers using Node.js, TypeScript, Python, PostgreSQL, and Supabase.',
    'We design structured backend APIs, server endpoints, webhook integrations, and role-gated authentication layers using Node.js, TypeScript, Python, PostgreSQL, and Supabase.',
    'Server',
    '["REST API Endpoints & Server-Side Business Logic","Multi-Role Authentication (RBAC) & OAuth 2.0 Integration","Input Validation, Rate Limiting & Security Hardening","API Contracts & Integration Test Verification"]'::jsonb,
    '["REST API Endpoints & Server-Side Business Logic","Multi-Role Authentication (RBAC) & OAuth 2.0 Integration","Input Validation, Rate Limiting & Security Hardening","API Contracts & Integration Test Verification"]'::jsonb,
    '["Predictable API performance backed by strict input validation","Clear separation between public endpoints and role-protected admin actions","Ready-to-scale data pipelines without brittle third-party workarounds"]'::jsonb,
    '["NITROX Technology Platform","FormulaX Pro"]'::jsonb,
    'Custom Quotation Request',
    '2 – 4 Weeks',
    '["Node.js","TypeScript","Python","Supabase","PostgreSQL","REST APIs"]'::jsonb,
    '[{"step":"01","title":"API Contract & Auth Design","description":"Defining endpoints, data payloads, and role permission rules."},{"step":"02","title":"Server Engineering","description":"Building validated handlers, webhooks, and access guards."},{"step":"03","title":"Load & Security Testing","description":"Verifying authorization boundaries and response reliability."}]'::jsonb,
    'Order Service',
    '/order?service=Backend+Development',
    2, true, true
  ),
  (
    'A. Development',
    'Full-Stack Development',
    'Full-Stack Development',
    'full-stack-web-development',
    'End-to-End Web Applications, Admin Panels & Client Trackers',
    'Complete web applications combining React frontends, Supabase PostgreSQL databases, RBAC admin studios, and request trackers.',
    'Our flagship full-stack service connects polished public interfaces with real-time PostgreSQL databases, role-protected CMS dashboards, and secure file workflows—giving you a single cohesive web product.',
    'Our flagship full-stack service connects polished public interfaces with real-time PostgreSQL databases, role-protected CMS dashboards, and secure file workflows—giving you a single cohesive web product.',
    'Code2',
    '["Complete Full-Stack Web Application & Custom Admin Panel","Secret-Protected Request Tracker & Order Workflow System","PostgreSQL Database Schema & Row-Level Security (RLS)","Cloud Storage Buckets & Production Deployment"]'::jsonb,
    '["Complete Full-Stack Web Application & Custom Admin Panel","Secret-Protected Request Tracker & Order Workflow System","PostgreSQL Database Schema & Row-Level Security (RLS)","Cloud Storage Buckets & Production Deployment"]'::jsonb,
    '["Manage your site content, orders, and files directly from one admin panel","End-to-end consistency between UI states, APIs, and database rules","Single accountable engineering lead from blueprint through launch"]'::jsonb,
    '["NITROX Technology Platform","VYRO Sports","FormulaX Pro"]'::jsonb,
    'Custom Quotation Request',
    '3 – 6 Weeks',
    '["React","TypeScript","Node.js","Supabase","PostgreSQL","Tailwind CSS"]'::jsonb,
    '[{"step":"01","title":"Full-Stack Blueprint","description":"Modeling database schemas, UI flows, and RBAC roles."},{"step":"02","title":"Integrated Engineering","description":"Connecting frontend, backend, auth, and storage buckets."},{"step":"03","title":"Security Audit & Launch","description":"Verifying RLS policies and deploying to production."}]'::jsonb,
    'Order Service',
    '/order?service=Full-Stack+Development',
    3, true, true
  ),
  (
    'A. Development',
    'Software Development',
    'Software Development',
    'software-development',
    'Custom Business Software, Internal Tools & Operations Systems',
    'Tailored business software, operations dashboards, telemetry tools, and workflow automation built around your requirements.',
    'We build custom software applications in TypeScript, Python, C++, and C# tailored to your team workflows, data processing needs, reporting exports, and security standards.',
    'We build custom software applications in TypeScript, Python, C++, and C# tailored to your team workflows, data processing needs, reporting exports, and security standards.',
    'Cpu',
    '["Custom Software Architecture & Modular Source Code","Role-Gated Operations & Analytics Dashboards","Data Export, Reporting & Workflow Automation","Technical Documentation & Handover Walkthrough"]'::jsonb,
    '["Custom Software Architecture & Modular Source Code","Role-Gated Operations & Analytics Dashboards","Data Export, Reporting & Workflow Automation","Technical Documentation & Handover Walkthrough"]'::jsonb,
    '["Eliminate repetitive manual spreadsheets and fragmented workflows","Own clean, documented software tailored to your exact operational rules","Verified core calculations backed by automated unit tests"]'::jsonb,
    '["FormulaX Pro","NITROX Technology Platform"]'::jsonb,
    'Custom Quotation Request',
    '4 – 8 Weeks',
    '["TypeScript","Python","C++","C#","React","PostgreSQL"]'::jsonb,
    '[{"step":"01","title":"Requirements & Systems Spec","description":"Mapping operational workflows and core data structures."},{"step":"02","title":"Iterative Software Build","description":"Engineering core modules with automated unit testing."},{"step":"03","title":"QA & Release Packaging","description":"Delivering verified builds and documented source code."}]'::jsonb,
    'Order Service',
    '/order?service=Software+Development',
    4, true, true
  ),
  (
    'A. Development',
    'Android Development',
    'Android Development',
    'android-development',
    'Android Applications, APK/AAB Packaging & Installable Mobile PWAs',
    'Mobile-first Android applications, installable Progressive Web Apps (PWAs), and responsive mobile experiences.',
    'We craft responsive Android applications and installable PWAs built with Android Studio and modern web stacks—complete with offline caching, cloud sync, and clean APK/AAB release builds.',
    'We craft responsive Android applications and installable PWAs built with Android Studio and modern web stacks—complete with offline caching, cloud sync, and clean APK/AAB release builds.',
    'Smartphone',
    '["Android Application Build & Signed APK / AAB Package","Installable Progressive Web App (PWA) with Offline Support","Thumb-First Mobile Navigation & Responsive Cards","Cloud Authentication & Real-Time Data Sync"]'::jsonb,
    '["Android Application Build & Signed APK / AAB Package","Installable Progressive Web App (PWA) with Offline Support","Thumb-First Mobile Navigation & Responsive Cards","Cloud Authentication & Real-Time Data Sync"]'::jsonb,
    '["Smooth, responsive performance even on everyday mid-range Android devices","Ready-to-distribute APK/AAB packages or instant browser-installable PWAs","Consistent real-time sync with your central database and web platform"]'::jsonb,
    '["Android & Installable PWA Client Super-App — DEMO","VYRO Sports"]'::jsonb,
    'Custom Quotation Request',
    '3 – 5 Weeks',
    '["Android Studio","React","TypeScript","PWA","Supabase"]'::jsonb,
    '[{"step":"01","title":"Mobile UX & Screen Architecture","description":"Designing thumb-friendly mobile flows and screen states."},{"step":"02","title":"App Build & Cloud Sync","description":"Implementing mobile views, auth, and backend integration."},{"step":"03","title":"APK Packaging & Device QA","description":"Testing on Android viewports and packaging release builds."}]'::jsonb,
    'Order Service',
    '/order?service=Android+Development',
    5, true, true
  ),
  (
    'B. Design & Creative',
    '3D Game Development',
    '3D Game Development',
    '3d-game-development',
    'Interactive 3D Game Systems, Tactical HUDs & Unity / Unreal Mechanics',
    'Interactive 3D gameplay prototypes, tactical game HUD/UI kits, lobby menus, and engine-ready Unity and Unreal systems.',
    'Led by Agency Founder Mr. Jibon Barman, we build interactive 3D game prototypes, responsive tactical HUDs, inventory menus, and clean engine-ready scenes for Unity, Unreal Engine, and WebGL.',
    'Led by Agency Founder Mr. Jibon Barman, we build interactive 3D game prototypes, responsive tactical HUDs, inventory menus, and clean engine-ready scenes for Unity, Unreal Engine, and WebGL.',
    'Gamepad2',
    '["Interactive 3D Game Environments & Gameplay Prototypes","Tactical Game HUD, Inventory & Mission Briefing UI Kits","Engine-Ready Assets for Unity 3D & Unreal Engine","Optimized Lighting, Shaders & Interactive Menus"]'::jsonb,
    '["Interactive 3D Game Environments & Gameplay Prototypes","Tactical Game HUD, Inventory & Mission Briefing UI Kits","Engine-Ready Assets for Unity 3D & Unreal Engine","Optimized Lighting, Shaders & Interactive Menus"]'::jsonb,
    '["Crisp, readable HUD and lobby interfaces tailored for player immersion","Cleanly structured Unity/Unreal assets ready for production expansion","Playable prototypes that help validate mechanics and pitch ideas early"]'::jsonb,
    '["NITROX 3D & Interactive Game HUD System","3D Tactical Game HUD & Interactive Lobby — DEMO"]'::jsonb,
    'Custom Quotation Request',
    '3 – 8 Weeks',
    '["Unity","Unreal Engine","Blender","C#","C++","Figma"]'::jsonb,
    '[{"step":"01","title":"Game Concept & HUD Spec","description":"Mapping player flow, camera framing, and game interface hierarchy."},{"step":"02","title":"Engine & 3D Scene Assembly","description":"Building core environments, HUD screens, and gameplay logic."},{"step":"03","title":"Optimization & Build Package","description":"Profiling frame pacing and delivering clean project files."}]'::jsonb,
    'Order Service',
    '/order?service=3D+Game+Development',
    6, true, true
  ),
  (
    'B. Design & Creative',
    '3D Modeling',
    '3D Modeling',
    '3d-modeling-and-design',
    'Hard-Surface 3D Modeling, Product Renders & Architectural Visualization',
    'Precision 3D assets, realistic product renders, futuristic architectural concepts, and interactive web 3D showcases.',
    'Engineered in Blender 3D by our Creative & 3D leadership team, we produce clean topology hard-surface models, studio lighting setups, and architectural visualizations tailored for products, brands, and games.',
    'Engineered in Blender 3D by our Creative & 3D leadership team, we produce clean topology hard-surface models, studio lighting setups, and architectural visualizations tailored for products, brands, and games.',
    'Box',
    '["Custom 3D Product, Industrial & Sci-Fi Hard-Surface Models","High-Resolution Studio Lighting & PBR Material Renders","Clean Quad Topology & UV-Mapped Game/Web Exports (GLB/FBX)","Architectural Concept & Environment Modeling"]'::jsonb,
    '["Custom 3D Product, Industrial & Sci-Fi Hard-Surface Models","High-Resolution Studio Lighting & PBR Material Renders","Clean Quad Topology & UV-Mapped Game/Web Exports (GLB/FBX)","Architectural Concept & Environment Modeling"]'::jsonb,
    '["Showcase complex products or concepts visually before manufacturing","Web-ready GLB and engine-ready FBX models with crisp silhouettes","Studio-lit renders ready for hero banners, decks, and social launches"]'::jsonb,
    '["CZ Disaster Defense City","NITROX 3D & Interactive Game HUD System"]'::jsonb,
    'Custom Quotation Request',
    '1 – 4 Weeks',
    '["Blender","Unreal Engine","Three.js","Figma"]'::jsonb,
    '[{"step":"01","title":"Reference & Silhouette Study","description":"Collecting proportions, blueprints, and lighting direction."},{"step":"02","title":"3D Modeling & PBR Texturing","description":"Constructing clean topology and physically based shaders."},{"step":"03","title":"Render & Multi-Format Export","description":"Delivering 4K renders plus GLB/FBX/Blend source files."}]'::jsonb,
    'Order Service',
    '/order?service=3D+Modeling',
    7, true, true
  ),
  (
    'C. AI & Technology',
    'AI & Machine Learning',
    'AI & Machine Learning',
    'ai-machine-learning',
    'AI Workflow Integration, Python ML Pipelines, Computer Vision & Automation',
    'Practical AI API integration, Python machine learning workflows, computer vision tools, and smart business automation.',
    'We help teams integrate AI capabilities responsibly into real software—building Python data pipelines, computer vision workflows with OpenCV, and clean web dashboards with human-in-the-loop controls.',
    'We help teams integrate AI capabilities responsibly into real software—building Python data pipelines, computer vision workflows with OpenCV, and clean web dashboards with human-in-the-loop controls.',
    'BrainCircuit',
    '["AI & Machine Learning API / Workflow Integration","Python Data Processing, Analytics & Computer Vision Scripts","Interactive AI Command Center & Telemetry UI","Security-Audited Server Proxy & Data Pipeline Architecture"]'::jsonb,
    '["AI & Machine Learning API / Workflow Integration","Python Data Processing, Analytics & Computer Vision Scripts","Interactive AI Command Center & Telemetry UI","Security-Audited Server Proxy & Data Pipeline Architecture"]'::jsonb,
    '["Automate repetitive classification, summarization, and inspection tasks","Keep private API keys and user data secured on server-side boundaries","Practical workflows built for reliability rather than brittle demos"]'::jsonb,
    '["AI Workflow & Analytics Command Center — DEMO","FormulaX Pro"]'::jsonb,
    'Custom Quotation Request',
    '2 – 5 Weeks',
    '["Python","TensorFlow","PyTorch","OpenCV","TypeScript","Supabase"]'::jsonb,
    '[{"step":"01","title":"Use-Case & Data Evaluation","description":"Defining automation goals, inputs, and validation checks."},{"step":"02","title":"Pipeline & Dashboard Build","description":"Developing Python/TypeScript workflows and UI controls."},{"step":"03","title":"Validation & Handover","description":"Testing model outputs, fallback behavior, and security guards."}]'::jsonb,
    'Order Service',
    '/order?service=AI+%26+Machine+Learning',
    8, true, true
  ),
  (
    'B. Design & Creative',
    'Graphic Design',
    'Graphic Design',
    'graphic-design',
    'Brand Visual Identity, Logo Systems, Marketing Kits & Campaign Graphics',
    'Distinctive brand identity systems, logos, social media campaign visuals, product showcase banners, and print-ready artwork.',
    'Led by Mr. Rocky Chondor Dash (Marketing & Graphic Design), we design cohesive logos, color systems, social campaign packs, and crisp vector/raster assets tailored to your audience.',
    'Led by Mr. Rocky Chondor Dash (Marketing & Graphic Design), we design cohesive logos, color systems, social campaign packs, and crisp vector/raster assets tailored to your audience.',
    'Palette',
    '["Logo Design, Brand Color Palette & Typography Guidelines","Social Media Campaign Graphics & Digital Ad Creative Kits","Product Showcase Banners, Pitch Deck Visuals & Posters","Editable Source Files (Photoshop, Illustrator, CorelDRAW)"]'::jsonb,
    '["Logo Design, Brand Color Palette & Typography Guidelines","Social Media Campaign Graphics & Digital Ad Creative Kits","Product Showcase Banners, Pitch Deck Visuals & Posters","Editable Source Files (Photoshop, Illustrator, CorelDRAW)"]'::jsonb,
    '["Stand out with a unified visual identity across web, print, and social feeds","Receive scalable vector files and organized templates for rapid reuse","Clear hierarchy and contrast designed to earn immediate attention"]'::jsonb,
    '["VYRO Sports","NITROX Technology Brand Identity"]'::jsonb,
    'Custom Quotation Request',
    '3 – 10 Days',
    '["Adobe Photoshop","Adobe Illustrator","CorelDRAW","Canva","Figma"]'::jsonb,
    '[{"step":"01","title":"Brand & Visual Brief","description":"Aligning on brand voice, target audience, and visual tone."},{"step":"02","title":"Concept & Graphic Creation","description":"Crafting vector logos, campaign layouts, and brand assets."},{"step":"03","title":"Multi-Format Export","description":"Delivering print-ready, web-optimized, and editable source files."}]'::jsonb,
    'Order Service',
    '/order?service=Graphic+Design',
    9, true, true
  ),
  (
    'B. Design & Creative',
    'UI/UX Design',
    'UI/UX Design',
    'ui-ux-design',
    'Figma Design Systems, Interactive Prototypes & Web / Mobile Product UX',
    'User-centered UI/UX design in Figma, interactive clickable prototypes, reusable design systems, and clean developer handoff.',
    'Collaboratively shaped by Mr. Jibon Barman and Mr. Rocky Chondor Dash, our UI/UX process turns complex product workflows into intuitive, accessible web and mobile interfaces.',
    'Collaboratively shaped by Mr. Jibon Barman and Mr. Rocky Chondor Dash, our UI/UX process turns complex product workflows into intuitive, accessible web and mobile interfaces.',
    'Layers',
    '["Complete Figma UI/UX Design System & Component Library","Interactive Clickable Desktop & Mobile Prototypes","User Journey Maps, Wireframes & Information Architecture","Developer Handoff Specs with Responsive Breakpoints"]'::jsonb,
    '["Complete Figma UI/UX Design System & Component Library","Interactive Clickable Desktop & Mobile Prototypes","User Journey Maps, Wireframes & Information Architecture","Developer Handoff Specs with Responsive Breakpoints"]'::jsonb,
    '["Validate user flows and catch usability friction before engineering begins","Consistent spacing, typography, and component states across every screen","Clean Figma handoff that speeds up frontend implementation"]'::jsonb,
    '["NITROX Technology Platform","VYRO Sports","FormulaX Pro"]'::jsonb,
    'Custom Quotation Request',
    '1 – 3 Weeks',
    '["Figma","Framer Motion","Adobe Photoshop","Adobe Illustrator"]'::jsonb,
    '[{"step":"01","title":"UX Research & Wireframing","description":"Mapping user journeys, screen hierarchy, and key flows."},{"step":"02","title":"High-Fidelity Figma UI","description":"Designing reusable components, color tokens, and screen states."},{"step":"03","title":"Prototype & Dev Handoff","description":"Delivering clickable prototypes and inspection specifications."}]'::jsonb,
    'Order Service',
    '/order?service=UI%2FUX+Design',
    10, true, true
  ),
  (
    'E. Engineering',
    'Robotics Engineering',
    'Robotics Engineering',
    'robotics-engineering',
    'Embedded Systems, Arduino/C++ Control Logic & Hardware/Software Prototyping',
    'Robotics control architecture, Arduino and C/C++ embedded firmware prototyping, sensor telemetry UIs, and 3D chassis modeling.',
    'We bridge embedded C/C++ firmware, KiCad schematics, real-time web telemetry dashboards, and 3D mechanical modeling in Blender for robotics R&D and smart-system prototypes.',
    'We bridge embedded C/C++ firmware, KiCad schematics, real-time web telemetry dashboards, and 3D mechanical modeling in Blender for robotics R&D and smart-system prototypes.',
    'Rocket',
    '["Embedded Control Logic & Firmware (C / C++ / Arduino / PlatformIO)","3D Mechanical & Structural Prototype Modeling (Blender)","Live Sensor Telemetry & Command Dashboard UI","Schematic Overview & Engineering Documentation"]'::jsonb,
    '["Embedded Control Logic & Firmware (C / C++ / Arduino / PlatformIO)","3D Mechanical & Structural Prototype Modeling (Blender)","Live Sensor Telemetry & Command Dashboard UI","Schematic Overview & Engineering Documentation"]'::jsonb,
    '["Unified hardware-to-dashboard workflow linking sensors with live web telemetry","Clear mechanical 3D visualizations prior to physical fabrication","Modular firmware structured cleanly for iterative testing"]'::jsonb,
    '["CZ Disaster Defense City","FormulaX Pro"]'::jsonb,
    'Custom Quotation Request',
    '2 – 6 Weeks',
    '["Arduino IDE","PlatformIO","KiCad","ROS","C++","Blender"]'::jsonb,
    '[{"step":"01","title":"System & Sensor Spec","description":"Defining hardware constraints, actuators, and telemetry formats."},{"step":"02","title":"Firmware & 3D Prototype","description":"Writing embedded control code and modeling 3D enclosures."},{"step":"03","title":"Telemetry & Verification","description":"Connecting command interfaces and testing reliability."}]'::jsonb,
    'Order Service',
    '/order?service=Robotics+Engineering',
    11, true, true
  ),
  (
    'E. Cloud & Infrastructure',
    'Cloud Computing',
    'Cloud Computing',
    'cloud-computing',
    'Cloud Architecture, Edge CDN, Networking & Automated Deployment Pipelines',
    'Reliable cloud infrastructure, CI/CD pipelines, Cloudflare edge routing, SSL/TLS networking, and hardened storage environments.',
    'We configure and harden production cloud environments—combining Cloudflare DNS/CDN routing, Nginx reverse proxies, automated GitHub CI/CD deploys, and public/private storage buckets.',
    'We configure and harden production cloud environments—combining Cloudflare DNS/CDN routing, Nginx reverse proxies, automated GitHub CI/CD deploys, and public/private storage buckets.',
    'Cloud',
    '["Cloud Infrastructure, DNS & Edge CDN Architecture Setup","Automated CI/CD Deployment Pipelines & HTTPS / TLS Security","Public & Private Cloud Storage Bucket Architecture","Access Control, Environment & Resilience Hardening"]'::jsonb,
    '["Cloud Infrastructure, DNS & Edge CDN Architecture Setup","Automated CI/CD Deployment Pipelines & HTTPS / TLS Security","Public & Private Cloud Storage Bucket Architecture","Access Control, Environment & Resilience Hardening"]'::jsonb,
    '["Low-latency global asset delivery powered by edge caching and HTTPS/TLS","Repeatable automated deployments without fragile manual server uploads","Strict isolation between public media assets and private client files"]'::jsonb,
    '["NITROX Technology Platform","FormulaX Pro"]'::jsonb,
    'Custom Quotation Request',
    '1 – 3 Weeks',
    '["Cloudflare","Nginx","Docker","HTTPS / TLS","Supabase","GitHub"]'::jsonb,
    '[{"step":"01","title":"Cloud & Network Blueprint","description":"Designing DNS topology, compute tiers, and security boundaries."},{"step":"02","title":"Provisioning & CI/CD","description":"Configuring cloud services, SSL, CDN, and automated deploys."},{"step":"03","title":"Resilience Verification","description":"Validating latency, access policies, and failover behavior."}]'::jsonb,
    'Get Quote',
    '/order?service=Cloud+Computing',
    12, true, true
  ),
  (
    'D. Growth & Marketing',
    'Digital Marketing',
    'Digital Marketing',
    'digital-marketing',
    'Multi-Channel Campaigns, Audience Growth & Conversion-Focused Creative',
    'Targeted digital marketing strategies, social media campaign execution, ad creative systems, and funnel analytics.',
    'Led by Mr. Rocky Chondor Dash (Marketing & Graphic Design), we pair strategic audience positioning with cohesive campaign visuals and analytics tracking to turn attention into qualified leads.',
    'Led by Mr. Rocky Chondor Dash (Marketing & Graphic Design), we pair strategic audience positioning with cohesive campaign visuals and analytics tracking to turn attention into qualified leads.',
    'TrendingUp',
    '["Multi-Channel Digital Campaign & Launch Strategy","High-Conversion Social Media & Display Ad Creative Kits","Landing Page Messaging & Conversion Funnel Alignment","Google Analytics (GA4) Attribution & Performance Reporting"]'::jsonb,
    '["Multi-Channel Digital Campaign & Launch Strategy","High-Conversion Social Media & Display Ad Creative Kits","Landing Page Messaging & Conversion Funnel Alignment","Google Analytics (GA4) Attribution & Performance Reporting"]'::jsonb,
    '["Consistent brand messaging and visuals across every social and ad channel","Clear visibility into which campaigns drive real inquiries and orders","Creative assets formatted cleanly for modern mobile feeds and web placements"]'::jsonb,
    '["VYRO Sports","NITROX Technology Platform"]'::jsonb,
    'Custom Quotation Request',
    '1 – 4 Weeks',
    '["Google Analytics","Semrush","Adobe Photoshop","Canva","Figma"]'::jsonb,
    '[{"step":"01","title":"Audience & Funnel Review","description":"Clarifying campaign goals, target personas, and messaging hooks."},{"step":"02","title":"Campaign & Creative Rollout","description":"Producing ad visuals, landing alignment, and tracking tags."},{"step":"03","title":"Analytics & Refinement","description":"Reviewing conversion metrics and optimizing active campaigns."}]'::jsonb,
    'Get Quote',
    '/order?service=Digital+Marketing',
    13, true, true
  ),
  (
    'D. Growth & Marketing',
    'SEO',
    'SEO',
    'seo',
    'Technical SEO Architecture, Schema.org JSON-LD & Core Web Vitals Optimization',
    'Technical search engineering, semantic HTML structure, Schema.org JSON-LD markup, keyword architecture, and search indexing.',
    'Led by Mr. Madhu Sudhuon Barman (Programming & SEO), we engineer search-friendly site architectures with clean canonical URLs, Schema.org structured data, fast Core Web Vitals, and Search Console verification.',
    'Led by Mr. Madhu Sudhuon Barman (Programming & SEO), we engineer search-friendly site architectures with clean canonical URLs, Schema.org structured data, fast Core Web Vitals, and Search Console verification.',
    'Globe',
    '["Technical SEO Audit, Crawlability & Canonical URL Fixes","Schema.org JSON-LD Structured Data & OpenGraph Cards","Core Web Vitals Speed & Semantic Content Optimization","Google Search Console, Sitemap.xml & Keyword Mapping"]'::jsonb,
    '["Technical SEO Audit, Crawlability & Canonical URL Fixes","Schema.org JSON-LD Structured Data & OpenGraph Cards","Core Web Vitals Speed & Semantic Content Optimization","Google Search Console, Sitemap.xml & Keyword Mapping"]'::jsonb,
    '["Stronger organic discoverability built directly into your site code and metadata","Rich search snippets with clean OpenGraph and JSON-LD structured data","Sustainable search health without spammy tactics or keyword stuffing"]'::jsonb,
    '["NITROX Technology Platform","VYRO Sports"]'::jsonb,
    'Custom Quotation Request',
    '1 – 3 Weeks',
    '["Google Search Console","Ahrefs","Semrush","Google Analytics","HTML5"]'::jsonb,
    '[{"step":"01","title":"Technical Crawl & Keyword Audit","description":"Identifying indexing gaps, metadata issues, and search intent."},{"step":"02","title":"On-Page & Schema Implementation","description":"Deploying structured data, clean headings, and speed fixes."},{"step":"03","title":"Search Console Monitoring","description":"Verifying sitemap coverage, Core Web Vitals, and rankings."}]'::jsonb,
    'Get Quote',
    '/order?service=SEO',
    14, true, true
  ),
  (
    'A. Development',
    'Database Management',
    'Database Management',
    'database-management',
    'PostgreSQL / Supabase Schema Architecture, RLS Security & Query Optimization',
    'Normalized PostgreSQL and Supabase database modeling, zero-trust Row-Level Security (RLS) policies, migrations, and query tuning.',
    'Jointly engineered by our Programming & SEO and Project Management & Cybersecurity leads, we design dependable relational schemas with clean SQL migrations and strict Row-Level Security.',
    'Jointly engineered by our Programming & SEO and Project Management & Cybersecurity leads, we design dependable relational schemas with clean SQL migrations and strict Row-Level Security.',
    'Database',
    '["Normalized PostgreSQL / Supabase Relational Schema & Migrations","Zero-Trust Row-Level Security (RLS) Policy Engineering","Role-Based Access Control (RBAC) & SQL Helper Functions","Indexing, Query Performance Tuning & Backup Strategy"]'::jsonb,
    '["Normalized PostgreSQL / Supabase Relational Schema & Migrations","Zero-Trust Row-Level Security (RLS) Policy Engineering","Role-Based Access Control (RBAC) & SQL Helper Functions","Indexing, Query Performance Tuning & Backup Strategy"]'::jsonb,
    '["Protect user, order, and business records at the database row level","Eliminate slow queries and inconsistent schema updates with idempotent migrations","Audit-ready role separation between guests, clients, and department admins"]'::jsonb,
    '["NITROX Technology Platform","FormulaX Pro"]'::jsonb,
    'Custom Quotation Request',
    '1 – 3 Weeks',
    '["PostgreSQL","Supabase","SQL","Firebase","Docker"]'::jsonb,
    '[{"step":"01","title":"Relational Data Modeling","description":"Designing normalized tables, foreign keys, and constraints."},{"step":"02","title":"RLS & Security Hardening","description":"Enforcing per-role and per-client data isolation rules."},{"step":"03","title":"Migration & Audit Verification","description":"Testing SQL migrations and query execution speed."}]'::jsonb,
    'Get Quote',
    '/order?service=Database+Management',
    15, true, true
  ),
  (
    'B. Design & Creative',
    'Video Editing',
    'Video Editing',
    'video-editing',
    'Commercial Video Editing, Motion Graphics, Product Showreels & Social Cuts',
    'Crisp commercial video editing, software and 3D product showreels, motion typography, color grading, and social video cuts.',
    'Our creative media team edits product walkthrough reels, brand promo videos, animated kinetic titles, and color-graded social cuts optimized for fast, sharp playback across web and mobile.',
    'Our creative media team edits product walkthrough reels, brand promo videos, animated kinetic titles, and color-graded social cuts optimized for fast, sharp playback across web and mobile.',
    'Video',
    '["Edited Product Demos, Brand Commercials & Agency Showreels","Custom Motion Graphics, Lower Thirds & Kinetic Typography","Color Grading, Sound Mixing & Audio Mastering","Web-Optimized MP4 / WebM & Multi-Aspect Social Exports"]'::jsonb,
    '["Edited Product Demos, Brand Commercials & Agency Showreels","Custom Motion Graphics, Lower Thirds & Kinetic Typography","Color Grading, Sound Mixing & Audio Mastering","Web-Optimized MP4 / WebM & Multi-Aspect Social Exports"]'::jsonb,
    '["Showcase software, 3D builds, and physical products clearly in seconds","Lightweight web/mobile video exports that load fast without buffering","Consistent color grading and motion language matched to your brand"]'::jsonb,
    '["NITROX Technology Platform","VYRO Sports"]'::jsonb,
    'Custom Quotation Request',
    '3 – 10 Days',
    '["Adobe Premiere Pro","Adobe After Effects","DaVinci Resolve","CapCut"]'::jsonb,
    '[{"step":"01","title":"Storyboard & Script Alignment","description":"Structuring pacing, visual story beats, and brand tone."},{"step":"02","title":"Editing, Motion & Color Grade","description":"Cutting footage, adding motion titles, and balancing audio."},{"step":"03","title":"Review & Multi-Format Export","description":"Delivering master renders and lightweight web/mobile cuts."}]'::jsonb,
    'Get Quote',
    '/order?service=Video+Editing',
    16, true, true
  )
ON CONFLICT (slug) DO UPDATE SET
  category_label = EXCLUDED.category_label,
  name = EXCLUDED.name,
  title = EXCLUDED.title,
  tagline = EXCLUDED.tagline,
  short_description = EXCLUDED.short_description,
  detailed_description = EXCLUDED.detailed_description,
  full_description = EXCLUDED.full_description,
  icon_name = EXCLUDED.icon_name,
  deliverables = EXCLUDED.deliverables,
  features = EXCLUDED.features,
  client_benefits = EXCLUDED.client_benefits,
  project_examples = EXCLUDED.project_examples,
  starting_price = EXCLUDED.starting_price,
  delivery_estimate = EXCLUDED.delivery_estimate,
  technologies = EXCLUDED.technologies,
  process_steps = EXCLUDED.process_steps,
  cta_label = EXCLUDED.cta_label,
  cta_href = EXCLUDED.cta_href,
  display_order = EXCLUDED.display_order,
  is_featured = EXCLUDED.is_featured,
  is_published = EXCLUDED.is_published,
  updated_at = now();

-- -----------------------------------------------------------------------------
-- 2. ALL 15 SKILL CATEGORIES + NETWORKING SKILLS
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'skill_categories'
  ) THEN
    ALTER TABLE public.skill_categories
      ADD COLUMN IF NOT EXISTS icon TEXT DEFAULT 'Cpu',
      ADD COLUMN IF NOT EXISTS description TEXT,
      ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true;

    INSERT INTO public.skill_categories (name, slug, description, icon, display_order, is_published)
    VALUES
      ('Programming & Development', 'programming-development', 'VS Code, Acode, Android Studio, Python, TypeScript, JavaScript, HTML5, CSS3, C++, C, C#, Java, and SQL.', 'Code2', 1, true),
      ('Frontend & Backend', 'frontend-backend', 'React, Node.js, Vite, Tailwind CSS, Framer Motion, and REST APIs.', 'Layout', 2, true),
      ('Database & Cloud', 'database-cloud', 'Supabase, Firebase, PostgreSQL, Row-Level Security, and Cloud Storage.', 'Database', 3, true),
      ('Graphic Design & Branding', 'graphic-design-branding', 'Adobe Photoshop, Adobe Illustrator, CorelDRAW, Canva, and brand visual identity systems.', 'Palette', 4, true),
      ('UI/UX & Product Design', 'ui-ux-product-design', 'Figma, interactive prototyping, design systems, Android UI, and installable PWA experiences.', 'Smartphone', 5, true),
      ('3D Modeling & Visualization', '3d-modeling-visualization', 'Blender 3D hard-surface modeling, architectural visualization, lighting, and spatial rendering.', 'Box', 6, true),
      ('Game Development', 'game-development', 'Unity and Unreal Engine interactive 3D worlds, tactical HUD/UI systems, and gameplay prototyping.', 'Gamepad2', 7, true),
      ('Video Editing & Motion Graphics', 'video-editing-motion-graphics', 'Adobe After Effects, Adobe Premiere Pro, CapCut, and DaVinci Resolve motion graphics and color grading.', 'Film', 8, true),
      ('AI & Machine Learning', 'ai-machine-learning', 'Python, TensorFlow, PyTorch, and OpenCV intelligent automation and computer vision workflows.', 'BrainCircuit', 9, true),
      ('Robotics & Electronics', 'robotics-electronics', 'Arduino IDE, PlatformIO, KiCad, ROS, embedded microcontroller systems, and space engineering concepts.', 'Cpu', 10, true),
      ('SEO & Digital Marketing', 'seo-digital-marketing', 'Google Search Console, Google Analytics, Ahrefs, and Semrush technical SEO and growth intelligence.', 'TrendingUp', 11, true),
      ('Project Management & Collaboration', 'project-management-collaboration', 'Trello, Notion, and Jira agile sprint tracking, milestone planning, and technical documentation.', 'Kanban', 12, true),
      ('Version Control & DevOps', 'version-control-devops', 'GitHub, Git, Docker, Vercel, and Netlify continuous integration and global edge deployment.', 'GitBranch', 13, true),
      ('Communication & Productivity', 'communication-productivity', 'Slack and Discord real-time agency coordination, client channels, and rapid feedback loops.', 'MessageSquare', 14, true),
      ('Networking & Cloud Infrastructure', 'networking', 'Cloudflare CDN, Nginx reverse proxies, HTTPS/TLS encryption, TCP/IP & DNS routing, and WireGuard secure tunnels.', 'Network', 15, true)
    ON CONFLICT (slug) DO UPDATE SET
      name = EXCLUDED.name,
      description = EXCLUDED.description,
      icon = EXCLUDED.icon,
      display_order = EXCLUDED.display_order,
      is_published = EXCLUDED.is_published;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'skills'
  ) THEN
    ALTER TABLE public.skills
      ADD COLUMN IF NOT EXISTS category_id UUID,
      ADD COLUMN IF NOT EXISTS icon TEXT DEFAULT 'Code2',
      ADD COLUMN IF NOT EXISTS icon_provider TEXT DEFAULT 'simple-icons',
      ADD COLUMN IF NOT EXISTS icon_key TEXT,
      ADD COLUMN IF NOT EXISTS learning_status TEXT DEFAULT 'Actively Used',
      ADD COLUMN IF NOT EXISTS level_label TEXT DEFAULT 'Actively Used',
      ADD COLUMN IF NOT EXISTS assigned_members JSONB DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS related_projects JSONB DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS description TEXT,
      ADD COLUMN IF NOT EXISTS orbit_ring INTEGER NOT NULL DEFAULT 6,
      ADD COLUMN IF NOT EXISTS orbit_angle NUMERIC NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS orbit_speed NUMERIC NOT NULL DEFAULT 0.46,
      ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true;

    INSERT INTO public.skills (
      category_id, name, slug, description, icon, icon_provider, icon_key,
      learning_status, level_label, assigned_members, related_projects,
      is_featured, is_published, orbit_ring, orbit_angle, orbit_speed, display_order
    )
    SELECT
      (SELECT id FROM public.skill_categories WHERE slug = 'networking' LIMIT 1),
      v.name,
      v.slug,
      v.description,
      v.icon,
      v.icon_provider,
      v.icon_key,
      v.learning_status,
      v.learning_status,
      v.assigned_members,
      v.related_projects,
      v.is_featured,
      true,
      6,
      v.orbit_angle,
      0.46,
      v.display_order
    FROM (
      VALUES
        ('Cloudflare', 'cloudflare', 'Global DNS routing, edge caching, DDoS mitigation, and SSL/TLS termination.', 'BrandCloudflare', 'custom-svg', 'BrandCloudflare', 'Actively Used', '["Madhu","Bayazid"]'::jsonb, '["NITROX Technology Agency Platform"]'::jsonb, true, 14, 52),
        ('Nginx', 'nginx', 'High-concurrency reverse proxy routing, HTTP/2 load balancing, and static asset serving.', 'BrandNginx', 'custom-svg', 'BrandNginx', 'Familiar', '["Madhu","Bayazid"]'::jsonb, '["NITROX Technology Agency Platform"]'::jsonb, true, 42, 53),
        ('HTTPS / TLS', 'https-tls', 'End-to-end transport encryption, HSTS enforcement, and automated certificate management.', 'Lock', 'lucide', 'Lock', 'Actively Used', '["Bayazid","Madhu"]'::jsonb, '["NITROX Technology Agency Platform","FormulaX Pro"]'::jsonb, true, 70, 54),
        ('TCP/IP & DNS', 'tcp-ip-dns', 'Domain DNS architecture, SPF/DKIM/DMARC records, latency diagnostics, and API routing.', 'Network', 'lucide', 'Network', 'Actively Used', '["Madhu","Bayazid"]'::jsonb, '["NITROX Technology Agency Platform"]'::jsonb, true, 98, 55),
        ('WireGuard', 'wireguard', 'Lightweight encrypted peer-to-peer tunnels for private staging and admin infrastructure.', 'Shield', 'lucide', 'Shield', 'Familiar', '["Bayazid"]'::jsonb, '["NITROX Technology Agency Platform"]'::jsonb, false, 126, 56)
    ) AS v(name, slug, description, icon, icon_provider, icon_key, learning_status, assigned_members, related_projects, is_featured, orbit_angle, display_order)
    ON CONFLICT (slug) DO UPDATE SET
      category_id = EXCLUDED.category_id,
      name = EXCLUDED.name,
      description = EXCLUDED.description,
      icon = EXCLUDED.icon,
      icon_provider = EXCLUDED.icon_provider,
      icon_key = EXCLUDED.icon_key,
      learning_status = EXCLUDED.learning_status,
      level_label = EXCLUDED.level_label,
      assigned_members = EXCLUDED.assigned_members,
      related_projects = EXCLUDED.related_projects,
      is_featured = EXCLUDED.is_featured,
      is_published = true;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. FOUR OFFICIAL DEPARTMENTS
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'departments'
  ) THEN
    ALTER TABLE public.departments
      ADD COLUMN IF NOT EXISTS tagline TEXT,
      ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS icon_name TEXT DEFAULT 'Layers',
      ADD COLUMN IF NOT EXISTS accent_color TEXT DEFAULT '#164BFF',
      ADD COLUMN IF NOT EXISTS capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS technologies JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS active_focus TEXT,
      ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true;

    INSERT INTO public.departments (
      name, slug, tagline, description, icon_name, accent_color,
      capabilities, technologies, active_focus, display_order, is_published
    )
    VALUES
      (
        'Founder & Creative / 3D / Game / UI/UX',
        'creative-3d-game-uiux',
        'Led by Jibon — 3D Modeling, Game UI/HUD, Interactive Motion & Product UI/UX',
        'Directs agency creative vision, glassmorphic UI/UX design systems, hard-surface 3D modeling in Blender, and interactive game UI concepts for Unreal, Unity, and web.',
        'Box',
        '#B7FF00',
        '["UI/UX Design Systems & Figma Prototyping","Hard-Surface 3D Modeling & Architectural Visualization","Tactical Game HUD, Menu & Interactive UI Concepts","3D Web Motion & Choreographed Brand Experiences"]'::jsonb,
        '["Figma","Blender 3D","Unreal Engine","Unity 3D","Game UI / HUD","Framer Motion"]'::jsonb,
        '3D Spatial Assets, Game UI & Product Design Systems',
        1,
        true
      ),
      (
        'Programming & Technical SEO',
        'programming-and-seo',
        'Led by Madhu — Full-Stack Web Engineering, Supabase PostgreSQL & Technical SEO',
        'Architects production React and TypeScript web applications, normalized Supabase PostgreSQL databases, REST APIs, and search-engine-optimized digital platforms.',
        'Code2',
        '#164BFF',
        '["Full-Stack React, TypeScript & Vite Web Applications","Supabase PostgreSQL Schemas & Cloud Storage Pipelines","Technical SEO, Schema.org JSON-LD & Core Web Vitals","Custom Software, Python Automation & AI/ML Integration"]'::jsonb,
        '["React","TypeScript","JavaScript","Python","Supabase","PostgreSQL","Technical SEO"]'::jsonb,
        'Full-Stack Web Platforms & Search Performance',
        2,
        true
      ),
      (
        'Marketing & Graphic Design',
        'marketing-and-graphic-design',
        'Led by Rocky — Brand Visual Identity, Graphic Systems & Digital Marketing',
        'Creates distinctive brand visual identities, high-conversion marketing graphics, social media campaign kits, and product presentation media.',
        'Palette',
        '#B7FF00',
        '["Brand Identity, Logo & Visual Style Guidelines","Digital Marketing Strategy & Social Media Campaign Kits","Product Showcase Graphics, Banners & Pitch Deck Media","High-Resolution Vector & Raster Asset Production"]'::jsonb,
        '["Photoshop","Illustrator","Figma","Digital Marketing","Brand & Media Kits"]'::jsonb,
        'Brand Growth, Campaign Creative & Visual Identity',
        3,
        true
      ),
      (
        'Project Management & Cybersecurity',
        'project-management-and-cybersecurity',
        'Led by Bayazid — Agile Delivery, RLS Security Auditing & Quality Assurance',
        'Oversees client orders, milestone scoping, application security hardening, PostgreSQL Row-Level Security (RLS) policy auditing, and verified deliverable releases.',
        'Rocket',
        '#164BFF',
        '["Agile Project Management, Quotation Scoping & Milestone QA","PostgreSQL Row-Level Security (RLS) & RBAC Auditing","Input Validation, URL/SVG Sanitization & Security Reviews","Secure Request Tracker File Delivery & Release Coordination"]'::jsonb,
        '["Cybersecurity & RLS","RBAC & OAuth","Supabase","PostgreSQL","Agile Delivery"]'::jsonb,
        'Zero-Trust Application Security & Client Delivery',
        4,
        true
      )
    ON CONFLICT (slug) DO UPDATE SET
      name = EXCLUDED.name,
      tagline = EXCLUDED.tagline,
      description = EXCLUDED.description,
      icon_name = EXCLUDED.icon_name,
      accent_color = EXCLUDED.accent_color,
      capabilities = EXCLUDED.capabilities,
      technologies = EXCLUDED.technologies,
      active_focus = EXCLUDED.active_focus,
      display_order = EXCLUDED.display_order,
      is_published = true;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. OFFICIAL AGENCY FAQS (WITH UPDATED PASSWORDLESS /track GUIDANCE)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_faq_cat_id UUID;
  r_faq RECORD;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'faq_categories'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'faqs'
  ) THEN
    INSERT INTO public.faq_categories (name, slug, display_order)
    VALUES ('General Agency FAQs', 'general-agency-faqs', 1)
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name;

    SELECT id INTO v_faq_cat_id
    FROM public.faq_categories
    WHERE slug = 'general-agency-faqs'
    LIMIT 1;

    -- Repair legacy login wording on existing request-tracking FAQs if present
    UPDATE public.faqs
    SET answer = 'Open the Track Request page (/track) using the private Reference Code and Tracking Secret generated immediately when you submitted your order, booking, or custom brief—no account or password required. You can view live progress, review quotations, and download deliverables directly.',
        is_published = true
    WHERE lower(question) LIKE '%track my order%'
      AND answer LIKE '%/portal%';

    FOR r_faq IN
      SELECT *
      FROM (
        VALUES
          (
            'How is NITROX Technology organized across its four departments?',
            'NITROX Technology operates through four specialized departments: (1) Founder & Creative / 3D / Game / UI-UX led by Jibon, (2) Programming & SEO led by Madhu, (3) Marketing & Graphic Design led by Rocky, and (4) Project Management & Cybersecurity led by Bayazid.',
            1
          ),
          (
            'How do I book a service, choose a specialist, or request a quotation?',
            'Visit our Order & Book page (/order) to select a service or reference demo project, choose your preferred NITROX specialist (and preview their skills and projects before submitting), upload reference files, set your budget and deadline, and request a formal quotation.',
            2
          ),
          (
            'How do I track my order progress and download completed project files?',
            'Open the Track Request page (/track) using the private Reference Code and Tracking Secret generated immediately when you submitted your order, booking, or custom brief—no account or password required. You can view live progress, review quotations, and download deliverables directly.',
            3
          ),
          (
            'Do you work with both Bangladesh and international clients?',
            'Yes. NITROX Technology is based in Bangladesh and collaborates with startups, enterprises, and creative teams globally with transparent milestone tracking and English communication.',
            4
          ),
          (
            'How does NITROX Technology secure client applications and admin panels?',
            'Our Project Management & Cybersecurity department enforces PostgreSQL Row-Level Security (RLS), role-based access control (RBAC), input and SVG sanitization, and private cloud storage buckets with time-limited signed URLs.',
            5
          ),
          (
            'Do you provide post-launch maintenance, SEO updates, and ongoing support?',
            'Yes. Stage 07 of our agency workflow covers continuous maintenance, technical SEO monitoring, security updates, marketing creative refreshes, and iterative feature expansions after launch.',
            6
          )
      ) AS t(question, answer, display_order)
    LOOP
      IF EXISTS (
        SELECT 1 FROM public.faqs
        WHERE lower(btrim(question)) = lower(btrim(r_faq.question))
      ) THEN
        UPDATE public.faqs
        SET answer = r_faq.answer,
            display_order = r_faq.display_order,
            is_published = true
        WHERE lower(btrim(question)) = lower(btrim(r_faq.question));
      ELSE
        INSERT INTO public.faqs (category_id, question, answer, display_order, is_published)
        VALUES (v_faq_cat_id, r_faq.question, r_faq.answer, r_faq.display_order, true);
      END IF;
    END LOOP;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. SAFE MERGE OF DEFAULT `website_content` CMS INTO `site_settings`
--    (Preserves any existing Admin customizations while populating missing keys)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_default_wc JSONB := jsonb_build_object(
    'hero_eyebrow', 'FULL-STACK ENGINEERING • 3D & GAME UI • BRAND GROWTH • CYBERSECURITY',
    'hero_headline', 'ENGINEERING SCALABLE DIGITAL PLATFORMS & 3D EXPERIENCES.',
    'hero_subheadline', 'NITROX Technology is a multidisciplinary creative technology agency building fast web platforms, mobile apps, interactive 3D and game interfaces, brand campaigns, and security-hardened software for ambitious teams worldwide.',
    'hero_primary_cta', 'Order & Book a Project',
    'hero_secondary_cta', 'Explore Agency Work',
    'agency_intro_eyebrow', '02 / ABOUT NITROX TECHNOLOGY',
    'agency_intro_heading', 'Turning Complex Ideas Into Measurable Impact.',
    'agency_intro_body', 'NITROX Technology brings software engineering, 3D and product design, digital marketing, and cybersecurity-guided delivery together under one roof. Instead of juggling disconnected freelancers, you work directly with specialized department leads from discovery through launch.',
    'about_page_eyebrow', 'ABOUT NITROX TECHNOLOGY',
    'about_page_title', 'Built Around Clarity, Craft & Production Reliability.',
    'about_page_subtitle', 'Four specialized departments working in sync—combining full-stack web engineering, interactive 3D and UI/UX systems, graphic design and marketing, and structured cybersecurity governance.',
    'mission_heading', 'Our Mission',
    'mission_body', 'To craft reliable web software, intuitive product interfaces, 3D visuals, and search-ready digital experiences that solve practical operational problems and support sustainable growth.',
    'vision_heading', 'Our Vision',
    'vision_body', 'To set a transparent standard for creative technology delivery—where clean code, expressive design, measurable marketing, and dependable data security work seamlessly together.',
    'why_choose_eyebrow', 'WHY CHOOSE NITROX TECHNOLOGY',
    'why_choose_heading', 'Direct Specialists. Transparent Milestones. Zero Guesswork.',
    'why_choose_subtitle', 'We keep communication direct, architectures maintainable, and every phase visible from initial quotation to final deliverable handover.',
    'why_choose_items', '[
      {"id":"why-1","title":"Four Specialized Departments","description":"Work directly with dedicated leads across Programming & SEO, Creative 3D & UI/UX, Marketing & Graphics, and Project Management & Cybersecurity."},
      {"id":"why-2","title":"Live Request Tracking Without Friction","description":"Submit service orders, specialist bookings, or custom scopes without creating an account, then track status updates, quotations, and deliverables via private tracking code."},
      {"id":"why-3","title":"Security & Clean Code Built In","description":"Relational PostgreSQL schemas, strict Row-Level Security policies, sanitized inputs, and role-gated access controls are engineered from day one."},
      {"id":"why-4","title":"Responsive Across Desktop & Mobile","description":"Every interface is tested across desktop and Android viewports for crisp readability, smooth motion performance, and accessible navigation."}
    ]'::jsonb,
    'departments_eyebrow', 'OUR FOUR DEPARTMENTS',
    'departments_heading', 'Specialized Teams Aligned Around Your Product.',
    'departments_subtitle', 'Each department focuses on a clear discipline while sharing unified standards for timelines, quality assurance, and client transparency.',
    'services_eyebrow', '04 / AGENCY CAPABILITIES',
    'services_heading', '16 Specialized Technology & Creative Services.',
    'services_subtitle', 'From frontend interfaces, backend APIs, cloud architecture, and database security to 3D modeling, UI/UX, SEO, digital marketing, and video production—choose the exact capability your project needs.',
    'projects_eyebrow', '03 / NITROX TECHNOLOGY WORK',
    'projects_heading', 'Featured Projects & Technical Showcases.',
    'projects_subtitle', 'Explore live platforms, architectural concepts, 3D builds, and downloadable project kits crafted across our engineering and creative studios.',
    'team_eyebrow', '05 / LEADERSHIP & SPECIALISTS',
    'team_heading', 'Meet the Department Leads Behind NITROX Technology.',
    'team_subtitle', 'Four focused leads uniting full-stack engineering and SEO, 3D and UI/UX design, visual marketing, and cybersecurity project delivery.',
    'tech_tools_eyebrow', 'TECHNOLOGY & TOOLS ECOSYSTEM',
    'tech_tools_heading', 'TOOLS FOR WHAT''S NEXT.',
    'tech_tools_subtitle', 'Every language, framework, 3D pipeline, marketing suite, networking layer, and DevOps tool powering our production builds.',
    'skills_eyebrow', 'SKILLS & SPECIALIZATIONS',
    'skills_heading', 'Practical Depth Across Code, Design, Cloud & Growth.',
    'skills_subtitle', 'Inspect the technical stacks, creative suites, networking infrastructure, and specialist ownership behind every NITROX Technology deliverable.',
    'solutions_eyebrow', 'INTEGRATED AGENCY SOLUTIONS',
    'solutions_heading', 'End-to-End Architectures Tailored to Real Workflows.',
    'solutions_subtitle', 'Multi-discipline solution packages combining engineering, 3D visualization, brand identity, and cybersecurity auditing into one cohesive delivery.',
    'development_eyebrow', 'ENGINEERING & DELIVERY WORKFLOW',
    'development_heading', 'How We Turn Ideas Into Production Releases.',
    'development_subtitle', 'A clear 7-stage process covering discovery, schema planning, UI/UX and 3D design, full-stack coding, security testing, launch, and continuous maintenance.',
    'faq_eyebrow', 'FREQUENTLY ASKED QUESTIONS',
    'faq_heading', 'Clear Answers Before We Start Building.',
    'faq_subtitle', 'Everything you need to know about our four departments, service ordering, specialist consultations, request tracking, and security practices.',
    'contact_eyebrow', '06 / START A CONVERSATION',
    'contact_heading', 'LET''S WORK TOGETHER.',
    'contact_subtitle', 'Share your project goals, preferred timeline, and scope. Every message is logged cleanly and routed to the right NITROX Technology lead.',
    'contact_form_instruction', 'Tell us what you are building, choose an estimated budget and timeline if helpful, and attach optional briefs—we respond promptly with clear next steps.',
    'order_page_title', 'Order a Service or Book a Specialist',
    'order_page_subtitle', 'No account required. Submit your project brief or book a 1-on-1 department consultation and receive an instant private Reference Code and Tracking Secret.',
    'order_form_instruction', 'Fill in your contact details, choose your service or specialist, outline your goals, and optionally upload reference files (PDF, PNG, JPG, ZIP).',
    'portal_page_title', 'NITROX Request Tracker',
    'portal_page_subtitle', 'Enter your official Reference Code and Tracking Secret to review live milestone updates, approve quotations, and download completed project deliverables.',
    'portal_lookup_instruction', 'Keep your Reference Code (e.g. NTX-...) and private Tracking Secret safe—you can inspect status history and files anytime.',
    'footer_tagline_line1', 'Innovative Technology.',
    'footer_tagline_line2', 'Better Tomorrow.',
    'footer_description', 'NITROX Technology is an international creative technology agency delivering full-stack engineering, 3D and UI/UX design, digital marketing, SEO, cloud networking, and security-audited project management.',
    'status_loading_message', 'Loading live NITROX Technology records…',
    'status_empty_message', 'No published records match this view yet.',
    'status_error_message', 'Unable to reach the live data service right now. Please retry in a moment.',
    'status_success_message', 'Your request has been saved securely. Our team will follow up shortly.'
  );
  v_existing JSONB;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'site_settings' AND column_name = 'setting_key'
  ) THEN
    SELECT setting_value INTO v_existing
    FROM public.site_settings
    WHERE setting_key = 'global_site_settings'
    LIMIT 1;

    IF v_existing IS NULL THEN
      INSERT INTO public.site_settings (setting_key, setting_value, is_public, updated_at)
      VALUES (
        'global_site_settings',
        jsonb_build_object('website_content', v_default_wc),
        true,
        now()
      )
      ON CONFLICT (setting_key) DO NOTHING;
    ELSE
      UPDATE public.site_settings
      SET setting_value = jsonb_set(
            COALESCE(setting_value, '{}'::jsonb),
            '{website_content}',
            v_default_wc || COALESCE(setting_value->'website_content', '{}'::jsonb),
            true
          ),
          updated_at = now()
      WHERE setting_key = 'global_site_settings';
    END IF;
  END IF;
END $$;

COMMIT;
