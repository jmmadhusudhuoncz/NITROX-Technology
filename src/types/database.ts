import type { WebsiteContentConfig } from '../utils/websiteContentConfig';

export type UserRole =
  | 'super_admin'
  | 'creative_admin'
  | 'marketing_admin'
  | 'project_admin'
  | 'programming_seo_admin'
  | 'marketing_graphics_admin'
  | 'pm_security_admin'
  | 'admin'
  | 'editor'
  | 'project_manager'
  | 'reviewer'
  | 'viewer'
  | 'client';

export type StudioAdminRole =
  | 'super_admin'
  | 'creative_admin'
  | 'marketing_admin'
  | 'project_admin';

export interface AgencyAdminRoleRecord {
  user_id: string;
  email: string;
  role: StudioAdminRole;
  full_name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type ProjectStatus =
  | 'live'
  | 'completed'
  | 'in_development'
  | 'prototype'
  | 'case_study'
  | 'coming_soon'
  | 'archived';

export type EnquiryStatus =
  | 'new'
  | 'contacted'
  | 'in_progress'
  | 'completed'
  | 'in_review'
  | 'replied'
  | 'archived';

export type OrderStatus =
  | 'submitted'
  | 'under_review'
  | 'quotation_sent'
  | 'accepted'
  | 'in_progress'
  | 'qa_review'
  | 'completed'
  | 'rejected'
  | 'cancelled'
  | 'Pending'
  | 'Reviewed'
  | 'Quoted'
  | 'Accepted'
  | 'In Progress'
  | 'Completed'
  | 'Rejected'
  | 'Cancelled';

export type SpecialistBookingStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Completed'
  | 'Cancelled';

export interface SpecialistBooking {
  id: string;
  booking_code: string;
  client_user_id: string | null;
  client_name: string;
  client_email: string;
  client_phone: string | null;
  company_name?: string | null;
  specialist_id: string;
  specialist_name: string;
  specialist_department?: string;
  department?: string;
  specialist_email: string;
  consultation_type: string;
  preferred_date: string;
  preferred_time: string;
  timezone?: string;
  meeting_details?: string;
  project_summary?: string;
  budget_range?: string | null;
  status: SpecialistBookingStatus;
  admin_notes?: string | null;
  meeting_link?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RobotKnowledgeItem {
  id: string;
  category:
    | 'Navigation'
    | 'Services'
    | 'Ordering'
    | 'Booking'
    | 'Bookings'
    | 'Projects'
    | 'Portal'
    | 'Team'
    | 'Security';
  question: string;
  answer: string;
  action_label?: string | null;
  action_href?: string | null;
  display_order: number;
  is_published: boolean;
}

export interface RobotSupportVideo {
  id: string;
  title: string;
  description: string;
  video_url: string;
  duration_label: string;
  display_order: number;
  is_published: boolean;
}

export interface RobotSupportConfig {
  is_enabled: boolean;
  assistant_name: string;
  assistant_tagline?: string;
  welcome_message?: string;
  mascot_video_url: string;
  greeting_title: string;
  greeting_subtitle: string;
  emergency_notice: string;
  whatsapp_number: string;
  support_email: string;
  live_support_whatsapp?: string;
  live_support_email?: string;
  knowledge_items: RobotKnowledgeItem[];
  support_videos: RobotSupportVideo[];
}

export type QuotationStatus =
  | 'pending'
  | 'sent'
  | 'accepted'
  | 'revision_requested';

export type ProjectAttachmentType =
  | 'ZIP'
  | 'APK'
  | 'Source Code'
  | 'Design File'
  | 'Documentation'
  | 'zip'
  | 'apk'
  | 'source_code'
  | 'design_file'
  | 'documentation'
  | string;

export type AssetVisibility = 'public' | 'private';

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  title: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserRoleAssignment {
  id: string;
  user_id: string;
  role: UserRole;
  created_at: string;
}

export interface AdminRoleAllowlistItem {
  id?: string;
  email: string;
  member_name: string;
  department: string;
  role: StudioAdminRole | string;
  is_active: boolean;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CarouselSettings {
  autoplay: boolean;
  direction: 'ltr' | 'rtl';
  speed_ms: number;
  infinite_loop: boolean;
  pause_on_hover: boolean;
  visible_cards: number;
  perspective_px: number;
}

export interface ContactChannel {
  id: string;
  platform: string;
  label: string;
  value: string;
  url: string;
  username?: string | null;
  icon_key: string;
  channel_type: 'direct' | 'social';
  display_order: number;
  is_enabled: boolean;
}

export interface ThemeSettings {
  accent_color: string;
  accent_bright: string;
  light_surface: string;
  dark_surface: string;
  display_font: string;
  body_font: string;
  enable_animations: boolean;
  respect_reduced_motion: boolean;
}

export interface ContactFormSettings {
  enabled: boolean;
  heading: string;
  subheadline: string;
  submit_label: string;
  require_privacy_consent: boolean;
  budget_options: string[];
  timeline_options: string[];
  scope_options?: string[];
  success_message: string;
}

export interface ConstellationNodeConfig {
  id: string;
  name: string;
  domain:
    | 'Development'
    | 'Creative Design'
    | '3D & Games'
    | 'AI & ML'
    | 'Engineering'
    | 'Marketing'
    | 'Management';
  shortDescription: string;
  relatedSoftware: string[];
  responsibleMember: string;
  responsibleDepartment: string;
  relatedProjects: Array<{ title: string; slug: string }>;
  x: number;
  y: number;
  accentColor: string;
  connections: string[];
  is_published?: boolean;
  display_order?: number;
}

export interface DevelopmentStep {
  id: string;
  step_number: string;
  title: string;
  tag: string;
  icon: string;
  summary: string;
  deliverables: string[];
  display_order: number;
  is_published: boolean;
}

export interface AnimationSettings {
  page_transitions_enabled: boolean;
  page_transition_style: 'fade-slide' | 'scale-fade' | 'minimal';
  scroll_reveal_enabled: boolean;
  text_animations_enabled: boolean;
  card_tilt_enabled: boolean;
  parallax_enabled: boolean;
  scroll_progress_enabled: boolean;
  back_to_top_enabled: boolean;
  transition_duration_ms: number;
}

export interface CtaBlock {
  id: string;
  eyebrow: string;
  headline: string;
  highlight_word: string;
  description: string;
  primary_label: string;
  primary_href: string;
  secondary_label: string;
  secondary_href: string;
  placement: 'home' | 'global' | 'services' | 'projects';
  is_published: boolean;
  display_order: number;
}

export interface FooterSettings {
  agency_description: string;
  copyright_text: string;
  show_quick_links: boolean;
  show_services_column: boolean;
  show_contact_column: boolean;
  show_social_icons: boolean;
  show_qr_card: boolean;
  location_label: string;
}

export interface AboutAgencyPillars {
  agency_introduction: string;
  mission_statement: string;
  vision_statement: string;
  business_goals: string[];
  what_we_do: string[];
  why_choose_us: Array<{ title: string; description: string }>;
  working_process_summary: string;
}

export type HomeSectionId =
  | 'hero'
  | 'about_agency'
  | 'agency_intro'
  | 'our_services'
  | 'services_overview'
  | 'featured_projects'
  | 'development_capabilities'
  | 'working_process'
  | 'technology_tools'
  | 'tech_tools_overview'
  | 'skills_expertise'
  | 'why_choose_nitrox'
  | 'teams'
  | 'team_preview'
  | 'testimonials'
  | 'faq'
  | 'contact_section'
  | 'contact_cta'
  | 'footer';

export interface HomeSectionConfigItem {
  id: HomeSectionId;
  order: number;
  number_label?: string;
  section_number_label?: string;
  title: string;
  headline?: string;
  subtitle: string;
  cta_label?: string;
  cta_href?: string;
  is_published: boolean;
}

export interface HeroSpotlightSettings {
  enabled: boolean;
  interval_ms: number;
  auto_rotate: boolean;
  pause_on_hover: boolean;
  greeting_text: string;
}

export interface SiteSettings {
  id: string;
  brand_name: string;
  founder_name?: string;
  contact_display_name?: string;
  logo_url?: string;
  hero_image_url?: string;
  founder_image_url?: string;
  tagline: string;
  hero_badge: string;
  hero_headline: string;
  hero_subheadline: string;
  hero_cta_primary_text: string;
  hero_cta_primary_href: string;
  hero_cta_secondary_text: string;
  hero_cta_secondary_href: string;
  company_overview: string;
  mission_statement: string;
  vision_statement: string;
  about_agency_pillars?: AboutAgencyPillars;
  contact_email: string;
  contact_phone: string;
  contact_location: string;
  whatsapp_number: string;
  whatsapp_url?: string;
  availability_status: string;
  social_links: {
    github?: string;
    github_username?: string;
    facebook?: string;
    x?: string;
    x_username?: string;
    linkedin?: string;
    youtube?: string;
    instagram?: string;
  };
  contact_channels?: ContactChannel[];
  contact_form_settings?: ContactFormSettings;
  theme_settings?: ThemeSettings;
  animation_settings?: AnimationSettings;
  cta_blocks?: CtaBlock[];
  footer_settings?: FooterSettings;
  development_steps?: DevelopmentStep[];
  home_sections_config?: HomeSectionConfigItem[];
  privacy_policy_content?: string;
  terms_conditions_content?: string;
  seo_defaults: {
    meta_title: string;
    meta_description: string;
    og_image: string;
    keywords: string[];
  };
  footer_text: string;
  carousel_settings?: CarouselSettings;
  robot_support_config?: RobotSupportConfig;
  constellation_nodes?: ConstellationNodeConfig[];
  hero_spotlight_settings?: HeroSpotlightSettings;
  language_config?: {
    defaultLanguage: string;
    disabledCodes: string[];
    customLanguages: Array<{
      code: string;
      name: string;
      nativeName: string;
      direction: 'ltr' | 'rtl';
      bcp47: string;
      regionLabel: string;
      googleFontHref?: string;
      isBuiltIn?: boolean;
      isEnabled?: boolean;
      customOverrides?: Record<string, string>;
    }>;
    translationOverrides: Record<string, Record<string, string>>;
  } | null;
  website_content?: Partial<WebsiteContentConfig> | null;
  updated_at: string;
}

export interface NavigationItem {
  id: string;
  label: string;
  href: string;
  location: 'header' | 'footer' | 'both';
  display_order: number;
  is_published: boolean;
  is_external: boolean;
  created_at: string;
}

export interface PageRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  hero_title: string | null;
  hero_description: string | null;
  meta_title: string | null;
  meta_description: string | null;
  og_image: string | null;
  is_published: boolean;
  updated_at: string;
}

export interface PageSection {
  id: string;
  page_slug: string;
  section_key: string;
  badge: string | null;
  heading: string;
  subheading: string | null;
  body_content: Record<string, unknown>;
  display_order: number;
  is_published: boolean;
  updated_at: string;
}

export interface ServiceCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  display_order: number;
  is_published: boolean;
}

export interface Service {
  id: string;
  category_id: string | null;
  category_label?: string | null;
  name: string;
  slug: string;
  tagline: string | null;
  short_description: string;
  detailed_description: string | null;
  icon_name: string;
  cover_image: string | null;
  video_url?: string | null;
  deliverables: string[];
  client_benefits?: string[];
  project_examples?: string[];
  starting_price?: string | null;
  delivery_estimate?: string | null;
  technologies: string[];
  process_steps: Array<{ step: string; title: string; description: string }>;
  cta_label: string;
  cta_href: string;
  display_order: number;
  is_featured: boolean;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface AgencySolution {
  id: string;
  title: string;
  slug: string;
  department: string;
  specialist_name: string;
  tagline: string;
  summary: string;
  description?: string | null;
  target_audience?: string | null;
  problem_solved: string;
  deliverables: string[];
  key_deliverables?: string[];
  technologies: string[];
  icon_name: string;
  cover_image: string | null;
  cta_label: string;
  display_order: number;
  is_featured: boolean;
  is_published: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Department {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  icon_name: string;
  accent_color: string;
  capabilities: string[];
  technologies: string[];
  active_focus: string;
  display_order: number;
  is_published: boolean;
  created_at: string;
}

export interface ProjectCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  technologies?: string[];
  display_order: number;
  is_published: boolean;
}

export interface ProjectImage {
  id: string;
  project_id: string;
  image_url: string;
  caption: string | null;
  display_order: number;
}

export interface ProjectAttachment {
  id: string;
  label: string;
  file_type?: ProjectAttachmentType;
  kind?: ProjectAttachmentType;
  file_url?: string;
  url?: string;
  file_size?: string;
  file_size_label?: string;
  version?: string;
}

export type ProjectMediaKind =
  | 'thumbnail'
  | 'screenshot'
  | 'website_preview'
  | 'app_ui'
  | 'design_preview'
  | 'demo_video'
  | 'video_poster'
  | 'document'
  | 'zip_deliverable'
  | 'apk_deliverable';

export interface ProjectMediaItem {
  id: string;
  project_id: string;
  media_kind: ProjectMediaKind;
  title: string;
  caption?: string | null;
  alt_text?: string | null;
  file_url: string;
  storage_bucket?: string;
  storage_path?: string | null;
  mime_type?: string | null;
  file_size_bytes?: number;
  display_order: number;
  is_published: boolean;
  created_at?: string;
}

export type CustomizationRequestStatus =
  | 'pending'
  | 'under_review'
  | 'quoted'
  | 'approved'
  | 'converted_to_order'
  | 'rejected'
  | 'archived';

export interface ProjectCustomizationRequest {
  id: string;
  request_code: string;
  project_id: string | null;
  project_slug: string;
  project_name: string;
  client_user_id: string;
  client_name: string;
  client_email: string;
  client_phone: string | null;
  company_name: string | null;
  project_type: string;
  desired_features: string[];
  preferred_technologies: string[];
  design_preferences: string | null;
  additional_functionality: string | null;
  required_modifications: string | null;
  reference_url: string | null;
  reference_file_path: string | null;
  reference_file_name: string | null;
  reference_file_bucket?: string | null;
  budget_range: string;
  expected_timeline: string;
  requirements_notes: string;
  additional_message: string | null;
  status: CustomizationRequestStatus;
  quotation_amount: string | null;
  quotation_currency?: string;
  quotation_notes: string | null;
  admin_response: string | null;
  admin_internal_notes: string | null;
  converted_order_id: string | null;
  converted_order_code: string | null;
  assigned_admin_role?: StudioAdminRole | string | null;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  category_id: string | null;
  category_name?: string;
  name: string;
  slug: string;
  tagline: string;
  summary: string;
  description: string | null;
  objectives?: string | null;
  completion_date?: string | null;
  development_process?: string | null;
  frontend_technologies?: string[];
  backend_technologies?: string[];
  database_technologies?: string[];
  frameworks_libraries?: string[];
  tools_software?: string[];
  development_skills?: string[];
  integrations?: string[];
  responsive_support?: string | null;
  security_features?: string[];
  project_results?: string[];
  performance_notes?: string | null;
  problem_statement: string | null;
  solution_architecture: string | null;
  key_outcomes: string[];
  features?: string[];
  tech_stack: string[];
  status: ProjectStatus;
  client_region: string | null;
  release_year: string | null;
  cover_image: string | null;
  gallery_images?: string[];
  design_previews?: string[];
  video_url?: string | null;
  video_poster_url?: string | null;
  youtube_url?: string | null;
  video_urls?: string[];
  demo_preview_url?: string | null;
  live_url: string | null;
  demo_url: string | null;
  github_url: string | null;
  download_url: string | null;
  assigned_team_member_id?: string | null;
  assigned_member_name?: string | null;
  assigned_department?: string | null;
  assigned_admin_role?: StudioAdminRole | string | null;
  attachments?: ProjectAttachment[];
  client_review_quote?: string | null;
  client_review_author?: string | null;
  client_review_role?: string | null;
  client_review_rating?: number | null;
  display_order: number;
  is_featured: boolean;
  is_published: boolean;
  is_hidden?: boolean;
  publish_status?: 'draft' | 'published';
  gallery?: ProjectImage[];
  created_at: string;
  updated_at: string;
}

export interface CaseStudy {
  id: string;
  project_id: string | null;
  title: string;
  slug: string;
  client_industry: string;
  executive_summary: string;
  architecture_overview: string;
  engineering_challenges: string;
  measurable_impact: Array<{ metric: string; label: string }>;
  technologies_used?: string[];
  cover_image: string | null;
  display_order?: number;
  is_published: boolean;
  created_at: string;
}

export interface AssetLibraryItem {
  id: string;
  title: string;
  description?: string | null;
  alt_text?: string | null;
  file_name: string;
  bucket_name: string;
  storage_path: string;
  public_url: string | null;
  mobile_media_url?: string | null;
  mime_type: string;
  file_size_bytes: number;
  category: string;
  folder?: string | null;
  section_key?: string | null;
  department_role?: string | null;
  related_project_id?: string | null;
  related_service_id?: string | null;
  tags: string[];
  used_in?: string[];
  visibility: AssetVisibility;
  project_id: string | null;
  uploaded_by: string | null;
  asset_category?: string | null;
  aspect_ratio?: string | null;
  width_px?: number | null;
  height_px?: number | null;
  source_type?: 'uploaded' | 'ai_generated' | 'manual_url' | null;
  ai_model?: string | null;
  ai_prompt?: string | null;
  version_number?: number;
  is_deleted?: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export type WebsiteMediaSectionKey =
  | 'homepage_hero'
  | 'robot_showcase'
  | 'about_agency'
  | 'featured_projects'
  | 'our_services'
  | 'why_nitrox'
  | 'teams'
  | 'client_reviews'
  | 'contact_section'
  | 'footer';

export type WebsiteSectionMediaType = 'image' | 'video' | 'document' | 'other';

export interface WebsiteSectionMedia {
  id: string;
  section_key: WebsiteMediaSectionKey;
  slot_key?: string | null;
  title: string;
  description?: string | null;
  alt_text?: string | null;
  file_name?: string | null;
  media_type: WebsiteSectionMediaType;
  media_url: string;
  mobile_media_url?: string | null;
  thumbnail_url?: string | null;
  bucket_name?: string | null;
  storage_path?: string | null;
  mime_type?: string | null;
  file_size_bytes?: number | null;
  related_project_id?: string | null;
  related_service_id?: string | null;
  asset_category?: string | null;
  aspect_ratio?: string | null;
  width_px?: number | null;
  height_px?: number | null;
  source_type?: 'uploaded' | 'ai_generated' | 'manual_url' | null;
  ai_model?: string | null;
  ai_prompt?: string | null;
  version_number?: number;
  is_published: boolean;
  is_primary: boolean;
  display_order: number;
  is_deleted?: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppRelease {
  id: string;
  project_id: string | null;
  app_name: string;
  platform: 'android_apk' | 'android_aab' | 'windows' | 'macos' | 'linux' | 'web_bundle' | 'documentation';
  version: string;
  build_number: number;
  release_notes: string | null;
  file_url: string;
  file_size_label: string;
  checksum_sha256: string | null;
  visibility: AssetVisibility;
  is_published: boolean;
  released_at: string;
}

export interface TeamAvatarAdjust {
  zoom: number;
  offset_x: number;
  offset_y: number;
  fit: 'auto' | 'contain' | 'cover' | 'circle';
}

export interface TeamMemberSpotlightMeta {
  enabled?: boolean;
  greeting_text?: string;
  highlighted_name?: string;
  role_headline?: string;
  quote?: string;
  stat_value?: string;
  stat_label?: string;
  experience_title?: string;
  experience_subtitle?: string;
  star_rating?: number;
  portfolio_url?: string;
  hire_url?: string;
}

export type MemberSkillStatus =
  | 'Learning'
  | 'Practicing'
  | 'Building Projects'
  | 'Experienced';

export interface TeamMemberSkillItem {
  id: string;
  team_member_id?: string;
  skill_name: string;
  skill_category: string;
  skill_description?: string | null;
  skill_status?: MemberSkillStatus | null;
  display_order: number;
  is_visible: boolean;
}

export interface TeamMemberProjectAssociation {
  id: string;
  team_member_id?: string;
  project_id?: string | null;
  project_slug: string;
  member_role?: string | null;
  contribution?: string | null;
  technologies?: string[];
  display_order: number;
  is_visible: boolean;
}

export interface TeamMemberExperienceEntry {
  id: string;
  team_member_id?: string;
  role_title: string;
  organization: string;
  period_label?: string | null;
  location?: string | null;
  description?: string | null;
  is_current?: boolean;
  display_order: number;
  is_visible: boolean;
}

export type MemberCredentialKind =
  | 'education'
  | 'certification'
  | 'training'
  | 'achievement';

export interface TeamMemberCredentialEntry {
  id: string;
  team_member_id?: string;
  entry_type: MemberCredentialKind;
  title: string;
  institution: string;
  period_label?: string | null;
  description?: string | null;
  credential_url?: string | null;
  display_order: number;
  is_visible: boolean;
}

export type MemberSocialPlatform =
  | 'github'
  | 'linkedin'
  | 'facebook'
  | 'instagram'
  | 'x'
  | 'youtube'
  | 'behance'
  | 'dribbble'
  | 'portfolio'
  | 'email';

export interface TeamMemberSocialLinkItem {
  id: string;
  team_member_id?: string;
  platform: MemberSocialPlatform;
  label?: string | null;
  url: string;
  is_public: boolean;
  display_order: number;
}

export interface TeamMemberSectionVisibility {
  about: boolean;
  skills: boolean;
  projects: boolean;
  experience: boolean;
  education: boolean;
  certifications: boolean;
  training: boolean;
  achievements: boolean;
  social: boolean;
  contact: boolean;
}

export interface TeamMember {
  id: string;
  full_name: string;
  role_title: string;
  department: string;
  bio: string | null;
  short_intro?: string | null;
  full_bio?: string | null;
  member_status?: string | null;
  professional_focus?: string[];
  responsibilities?: string[];
  areas_of_interest?: string[];
  section_visibility?: Partial<TeamMemberSectionVisibility>;
  show_public_email?: boolean;
  avatar_url: string | null;
  avatar_adjust?: TeamAvatarAdjust | null;
  spotlight_meta?: TeamMemberSpotlightMeta | null;
  intro_video_url?: string | null;
  skills: string[];
  tools?: string[];
  experience_summary?: string | null;
  project_slugs?: string[];
  skill_items?: TeamMemberSkillItem[];
  project_associations?: TeamMemberProjectAssociation[];
  experiences?: TeamMemberExperienceEntry[];
  education_entries?: TeamMemberCredentialEntry[];
  social_link_items?: TeamMemberSocialLinkItem[];
  admin_role_key?: StudioAdminRole | string | null;
  authorized_email?: string | null;
  email?: string | null;
  specialist_slug?: string | null;
  portfolio_url?: string | null;
  public_contact_email?: string | null;
  public_phone?: string | null;
  public_whatsapp?: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  social_links?: {
    github?: string;
    linkedin?: string;
    x?: string;
    facebook?: string;
    instagram?: string;
    youtube?: string;
    behance?: string;
    dribbble?: string;
    portfolio?: string;
    website?: string;
    email?: string;
    phone?: string;
    whatsapp?: string;
    _avatar_adjust?: TeamAvatarAdjust;
    _spotlight?: TeamMemberSpotlightMeta;
    _profile?: Record<string, unknown>;
  };
  display_order: number;
  is_published: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Testimonial {
  id: string;
  author_name: string;
  author_role: string;
  company_name: string;
  country: string | null;
  project_name?: string | null;
  avatar_url?: string | null;
  quote: string;
  rating: number | null;
  project_reference: string | null;
  display_order: number;
  is_published: boolean;
}

export interface FaqCategory {
  id: string;
  name: string;
  slug: string;
  display_order: number;
}

export interface FaqItem {
  id: string;
  category_id: string | null;
  category_name?: string;
  question: string;
  answer: string;
  display_order: number;
  is_published: boolean;
}

export interface JobOpening {
  id: string;
  title: string;
  slug: string;
  department: string;
  location: string;
  employment_type: 'Full-Time' | 'Contract' | 'Remote' | 'Hybrid';
  experience_level: string;
  summary: string;
  responsibilities: string[];
  requirements: string[];
  is_published: boolean;
  created_at: string;
}

export interface JobApplication {
  id: string;
  job_id: string | null;
  applicant_name: string;
  email: string;
  phone: string | null;
  portfolio_url: string | null;
  resume_url: string | null;
  cover_note: string | null;
  status: 'received' | 'shortlisted' | 'interviewing' | 'archived';
  created_at: string;
}

export interface PricingPlan {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  engagement_model: string;
  price_label: string;
  billing_cadence: string;
  features: string[];
  cta_label: string;
  cta_href: string;
  is_highlighted: boolean;
  display_order: number;
  is_published: boolean;
}

export interface ContactEnquiry {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  country?: string | null;
  company: string | null;
  subject: string | null;
  service_interest: string | null;
  project_type: string | null;
  budget_range: string | null;
  project_timeline: string | null;
  message: string;
  attachment_url: string | null;
  attachment_name: string | null;
  privacy_consent: boolean;
  is_important: boolean;
  status: EnquiryStatus;
  internal_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderReferenceFile {
  name: string;
  path?: string;
  url?: string;
  size_bytes?: number;
  size_label?: string;
}

export interface ServiceOrder {
  id: string;
  order_code: string;
  client_user_id: string | null;
  client_name: string;
  client_email: string;
  client_phone: string | null;
  client_company?: string | null;
  company_name?: string | null;
  service_id?: string | null;
  service_name: string;
  demo_project_id?: string | null;
  demo_project_name?: string | null;
  demo_project_slug?: string | null;
  similar_project_name?: string | null;
  similar_project_slug?: string | null;
  preferred_specialist_id?: string | null;
  preferred_specialist_name: string | null;
  preferred_department: string | null;
  project_title: string;
  project_details: string;
  reference_files: OrderReferenceFile[];
  budget_range: string | null;
  deadline_target?: string | null;
  deadline_label?: string | null;
  request_quotation?: boolean;
  quotation_requested?: boolean;
  status?: OrderStatus;
  order_status?: OrderStatus;
  progress_percent: number;
  quotation_amount: string | null;
  quotation_currency?: string;
  quotation_notes: string | null;
  quotation_status: QuotationStatus;
  campaign_id?: string | null;
  campaign_title?: string | null;
  discount_type?: CampaignDiscountType | null;
  discount_value?: number | null;
  discount_amount?: number | null;
  final_amount?: number | null;
  assigned_admin_role?: StudioAdminRole | string | null;
  internal_admin_notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderMessage {
  id: string;
  order_id: string;
  sender_user_id: string | null;
  sender_name: string;
  sender_role: 'client' | 'admin';
  message: string;
  attachment_url?: string | null;
  attachment_name?: string | null;
  is_read?: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface OrderDeliverable {
  id: string;
  order_id: string;
  title: string;
  file_type?: ProjectAttachmentType;
  file_kind?: ProjectAttachmentType;
  file_url: string;
  description?: string | null;
  storage_bucket?: string | null;
  storage_path?: string | null;
  file_size_label?: string | null;
  version_label: string;
  uploaded_by_name?: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface SkillCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  display_order: number;
  is_published: boolean;
  created_at: string;
}

export type SkillLearningStatus =
  | 'Actively Used'
  | 'Familiar'
  | 'Planned'
  | 'Exploring'
  | 'Learning'
  | 'Practicing'
  | 'Building Projects'
  | 'Experienced';

export interface Skill {
  id: string;
  category_id: string | null;
  category_name?: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  icon_provider?: 'simple-icons' | 'fa6' | 'lucide' | 'custom-svg' | 'custom-image' | null;
  icon_key?: string | null;
  custom_icon_url?: string | null;
  custom_svg?: string | null;
  icon_size?: number | null;
  level_label: string | null;
  learning_status?: SkillLearningStatus | null;
  assigned_members?: string[] | null;
  related_projects?: string[] | null;
  is_featured: boolean;
  is_published: boolean;
  display_order: number;
  orbit_ring: number | null;
  orbit_angle: number | null;
  orbit_speed: number | null;
  orbit_size: number | null;
  glow_color: string | null;
  created_at: string;
}

export interface OrbitStackSettings {
  id: string;
  section_title: string;
  section_subtitle: string;
  core_title: string;
  core_subtitle: string;
  orbit_speed_multiplier: number;
  auto_rotate: boolean;
  pause_on_hover: boolean;
  show_labels: boolean;
  show_orbits: boolean;
  enable_parallax: boolean;
  updated_at: string;
}

export interface DevelopmentSection {
  id: string;
  title: string;
  slug: string;
  short_description: string;
  full_description: string | null;
  icon: string;
  image_url: string | null;
  technologies: string[];
  highlights: string[];
  display_order: number;
  is_published: boolean;
  created_at: string;
}

export interface DemoProject {
  id: string;
  title: string;
  slug: string;
  category: string;
  short_description: string;
  full_description: string | null;
  cover_image: string | null;
  preview_image?: string | null;
  video_url?: string | null;
  technologies: string[];
  demo_url: string | null;
  github_url: string | null;
  badge_text: string;
  is_featured: boolean;
  is_published: boolean;
  display_order: number;
  created_at: string;
}

export interface Certificate {
  id: string;
  title: string;
  issuing_organization: string;
  issue_date: string | null;
  expiration_date?: string | null;
  credential_id: string | null;
  file_url: string | null;
  file_type: 'image' | 'pdf' | 'link';
  verification_url: string | null;
  description: string | null;
  category: string;
  team_member_id?: string | null;
  team_member_name?: string | null;
  team_member_slug?: string | null;
  display_order: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface ExperienceMilestone {
  id: string;
  title: string;
  period_label: string;
  description: string;
  category: string;
  icon: string;
  image_url: string | null;
  display_order: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface Achievement {
  id: string;
  title: string;
  category: string;
  metric_label: string | null;
  description: string;
  date_label: string | null;
  icon: string;
  is_verified: boolean;
  display_order: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export type VideoSectionId =
  | 'home'
  | 'about'
  | 'services'
  | 'solutions'
  | 'development'
  | 'projects'
  | 'skills'
  | 'team'
  | 'certificates'
  | 'experience'
  | 'reviews'
  | 'contact'
  | 'footer';

export type VideoOverlayTint = 'dark' | 'emerald-dark' | 'radial-dark' | 'left-scrim';

export interface SiteVideoAnimation {
  id: string;
  title: string;
  section: VideoSectionId;
  video_url: string;
  mobile_video_url: string | null;
  poster_url: string | null;
  fallback_image_url: string | null;
  is_enabled: boolean;
  autoplay: boolean;
  muted: boolean;
  loop: boolean;
  plays_inline: boolean;
  overlay_intensity: number;
  overlay_tint: VideoOverlayTint;
  object_position: string;
  animation_style: string | null;
  visual_theme: string | null;
  duration_seconds: number | null;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export type DepartmentTaskCategory = 'creative' | 'marketing' | 'security' | 'project' | 'general';
export type DepartmentTaskPriority = 'low' | 'normal' | 'high' | 'critical';
export type DepartmentTaskStatus = 'todo' | 'in_progress' | 'in_review' | 'blocked' | 'completed';

export interface DepartmentTask {
  id: string;
  title: string;
  description: string | null;
  task_category: DepartmentTaskCategory;
  assigned_role: StudioAdminRole;
  assigned_user_id: string | null;
  related_order_id: string | null;
  related_project_id: string | null;
  priority: DepartmentTaskPriority;
  status: DepartmentTaskStatus;
  progress_percent: number;
  due_date: string | null;
  status_notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type CampaignDiscountType = 'percentage' | 'fixed';
export type CampaignStatus = 'draft' | 'published' | 'expired';

export interface PromotionalCampaign {
  id: string;
  title: string;
  announcement_text: string;
  description: string | null;
  discount_type: CampaignDiscountType;
  discount_value: number;
  currency: string;
  applicable_service_ids: string[];
  applicable_project_ids: string[];
  banner_image_url: string | null;
  start_date: string;
  end_date: string;
  status: CampaignStatus;
  is_active: boolean;
  display_order: number;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CampaignCountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
  isExpired: boolean;
}

export type ClientRequestType = 'service_order' | 'specialist_booking' | 'custom_project';

export type ClientRequestWorkflowStatus =
  | 'New Request'
  | 'Under Review'
  | 'Contacted'
  | 'Quotation Preparing'
  | 'Quotation Sent'
  | 'Negotiation'
  | 'Approved'
  | 'In Progress'
  | 'On Hold'
  | 'Completed'
  | 'Cancelled'
  | 'Rejected';

export type ClientPaymentVerificationStatus =
  | 'Unpaid'
  | 'Advance Paid'
  | 'Partially Paid'
  | 'Fully Paid'
  | 'Refunded'
  | 'Disputed';

export type RequestPriorityLevel = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface ClientRequestRecord {
  id: string;
  reference_code: string;
  request_type: ClientRequestType;
  client_name: string;
  client_email: string;
  client_phone: string;
  client_whatsapp?: string | null;
  client_country?: string | null;
  company_name?: string | null;
  contact_preference: 'Email' | 'WhatsApp' | 'Phone Call';
  service_id?: string | null;
  service_category?: string | null;
  specialist_id?: string | null;
  specialist_name?: string | null;
  project_id?: string | null;
  project_title?: string | null;
  project_description: string;
  budget_range?: string | null;
  preferred_deadline?: string | null;
  preferred_time_slot?: string | null;
  consultation_type?: string | null;
  delivery_estimate?: string | null;
  required_features: string[];
  reference_links: string[];
  additional_instructions?: string | null;
  source_page?: string | null;
  current_status: ClientRequestWorkflowStatus;
  priority?: RequestPriorityLevel;
  is_archived?: boolean;
  cancellation_reason?: string | null;
  rejection_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RequestAssignmentTaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface RequestAssignmentEntry {
  id: string;
  request_id: string;
  team_member_id?: string | null;
  specialist_name: string;
  assigned_by_admin_id?: string | null;
  priority: RequestPriorityLevel;
  start_date?: string | null;
  deadline?: string | null;
  tasks: RequestAssignmentTaskItem[];
  status: 'Assigned' | 'In Progress' | 'Review' | 'Completed' | 'Reassigned';
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RequestStatusHistoryEntry {
  id: string;
  request_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by_admin_id?: string | null;
  changed_by_name?: string | null;
  note?: string | null;
  created_at: string;
}

export interface RequestPublicUpdateEntry {
  id: string;
  request_id: string;
  title: string;
  message: string;
  status_at_time?: string | null;
  published_by_name?: string | null;
  created_at: string;
}

export interface RequestInternalNoteEntry {
  id: string;
  request_id: string;
  author_admin_id?: string | null;
  author_name?: string | null;
  note: string;
  created_at: string;
}

export interface RequestCommunicationEntry {
  id: string;
  request_id: string;
  channel: 'Email' | 'WhatsApp' | 'Phone' | 'Meeting' | 'Negotiation' | 'Follow-up' | 'Internal' | 'System';
  direction: 'outbound' | 'inbound';
  subject?: string | null;
  summary: string;
  follow_up_date?: string | null;
  delivery_status: 'logged' | 'sent' | 'failed' | 'not_configured';
  logged_by_name?: string | null;
  created_at: string;
}

export interface RequestQuotationItemEntry {
  id: string;
  quotation_id: string;
  title: string;
  description?: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
  sort_order: number;
}

export interface RequestQuotationEntry {
  id: string;
  request_id: string;
  version: number;
  currency: string;
  subtotal: number;
  discount_type: 'none' | 'fixed' | 'percentage';
  discount_value: number;
  discount_amount: number;
  total_amount: number;
  delivery_estimate?: string | null;
  valid_until?: string | null;
  public_notes?: string | null;
  is_published: boolean;
  is_withdrawn?: boolean;
  withdrawn_at?: string | null;
  published_at?: string | null;
  client_decision: 'Pending' | 'Accepted' | 'Revision Requested';
  client_decision_notes?: string | null;
  client_decided_at?: string | null;
  created_at: string;
  items?: RequestQuotationItemEntry[];
}

export interface RequestPaymentEntry {
  id: string;
  request_id: string;
  agreed_price: number;
  amount: number;
  currency: string;
  payment_kind: 'advance' | 'partial' | 'final' | 'refund';
  payment_method: string;
  payment_date: string;
  transaction_reference?: string | null;
  evidence_url?: string | null;
  verification_status: ClientPaymentVerificationStatus;
  notes?: string | null;
  created_at: string;
}

export interface RequestFileEntry {
  id: string;
  request_id: string;
  file_kind: 'reference' | 'deliverable';
  bucket_name: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  is_published_to_client: boolean;
  created_at: string;
}

export interface RequestAuditLogEntry {
  id: string;
  request_id?: string | null;
  reference_code?: string | null;
  actor_type: 'guest' | 'admin' | 'system';
  actor_id?: string | null;
  actor_label?: string | null;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface NotificationDeliveryLog {
  id: string;
  dedupe_key: string;
  event_type: 'service_order' | 'specialist_booking' | 'custom_project' | 'contact_enquiry';
  request_id?: string | null;
  enquiry_id?: string | null;
  reference_code?: string | null;
  recipient_email: string;
  subject: string;
  status: 'Pending' | 'Sent' | 'Failed' | 'Retrying';
  attempt_count: number;
  provider: string;
  provider_message_id?: string | null;
  last_error?: string | null;
  payload_summary: Record<string, unknown>;
  last_attempt_at?: string | null;
  sent_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type {
  PromotionalAd,
  AdPlacement,
  AdFrequency,
} from '../utils/adsManager';

