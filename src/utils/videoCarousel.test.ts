import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProjectVideoSlides,
  computeNextCarouselSlide,
  shouldAutoplayCarouselVideo,
} from './videoCarousel';
import { BASELINE_VIDEO_ANIMATIONS } from './videoAnimation';
import type { DemoProject, Project } from '../types/database';

const SAMPLE_PROJECTS: Project[] = [
  {
    id: 'p-1',
    name: 'NITROX Agency Digital Platform',
    slug: 'nitrox-agency-platform',
    tagline: 'Enterprise Web & 3D Platform',
    summary: 'Full-stack React, TypeScript, and Supabase platform with role-based CMS.',
    description: 'Full-stack React, TypeScript, and Supabase platform with role-based CMS.',
    problem_statement: 'Need unified multi-department engineering platform.',
    solution_architecture: 'React + TypeScript + Supabase RLS.',
    category_id: 'c-1',
    category_name: 'Full-Stack Web Engineering',
    tech_stack: ['React', 'TypeScript', 'Supabase', 'Three.js'],
    status: 'completed',
    client_region: 'Global',
    release_year: '2026',
    cover_image: '/assets/video-posters/poster-home-prism.jpg',
    gallery_images: [],
    video_url:
      '/assets/aistudio/Spline_-_3D_Design_tool_in_the_browser_with_real-time_collaboration___3d_shapes_animation__Spline_logo__3d_transition_MP4__3fce019b.mp4',
    live_url: 'https://nitrox.tech',
    demo_url: null,
    github_url: null,
    download_url: null,
    key_outcomes: ['Zero-latency RLS data flow', '4-Admin RBAC architecture'],
    assigned_department: 'Programming & SEO Department',
    is_featured: true,
    is_published: true,
    display_order: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'p-2',
    name: 'Interactive 3D Product Configurator',
    slug: 'interactive-3d-configurator',
    tagline: 'Real-Time WebGL & Blender Showcase',
    summary: 'WebGL 3D product showcase and shader customization engine.',
    description: 'WebGL 3D product showcase and shader customization engine.',
    problem_statement: 'Need interactive 3D product visualization in browser.',
    solution_architecture: 'Three.js + Blender GLTF pipeline.',
    category_id: 'c-2',
    category_name: '3D & Interactive WebGL',
    tech_stack: ['Three.js', 'Blender', 'React', 'GLSL'],
    status: 'completed',
    client_region: 'Global',
    release_year: '2026',
    cover_image: '/assets/video-posters/poster-services-mascot.jpg',
    gallery_images: [],
    video_url: '/assets/aistudio/3D_Mascot_for_Landing_Page_MP4__8fb60c9a.mp4',
    live_url: null,
    demo_url: null,
    github_url: null,
    download_url: null,
    key_outcomes: ['60fps WebGL rendering', 'Interactive lighting controls'],
    assigned_department: 'Creative, 3D, Game & UI/UX Department',
    is_featured: true,
    is_published: true,
    display_order: 2,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

const SAMPLE_DEMOS: DemoProject[] = [
  {
    id: 'd-1',
    title: 'Cybernetic Fluid Motion Showreel',
    slug: 'cybernetic-fluid-showreel',
    category: '3D & Motion Graphics',
    short_description: 'Admin-uploaded 3D motion graphics and fluid visual reel.',
    full_description: 'Admin-uploaded 3D motion graphics and fluid visual reel.',
    preview_image: '/assets/video-posters/poster-contact-fluid.jpg',
    cover_image: '/assets/video-posters/poster-contact-fluid.jpg',
    video_url:
      '/assets/aistudio/Sfondo_grafico___Foto_di_sfondo__Sfondi_MP4__2711107b.mp4',
    demo_url: null,
    github_url: null,
    technologies: ['Blender', 'After Effects', 'WebGL'],
    badge_text: 'LIVE VIDEO DEMO',
    is_featured: true,
    is_published: true,
    display_order: 1,
    created_at: '2026-01-01T00:00:00Z',
  },
];

test('buildProjectVideoSlides builds slides from published projects and Admin-uploaded video demos', () => {
  const slides = buildProjectVideoSlides(
    SAMPLE_PROJECTS,
    SAMPLE_DEMOS,
    BASELINE_VIDEO_ANIMATIONS
  );
  assert.equal(slides.length, 3);
  for (const slide of slides) {
    assert.ok(slide.title.length > 0);
    assert.ok(slide.videoUrl.endsWith('.mp4') || slide.videoUrl.startsWith('https://'));
    assert.ok(slide.posterUrl.length > 0);
  }
});

test('computeNextCarouselSlide advances forward with direction 1 (exit left, enter from right) and wraps cleanly', () => {
  const step1 = computeNextCarouselSlide(0, 4, 'next');
  assert.deepEqual(step1, { nextIndex: 1, direction: 1 });

  const wrapForward = computeNextCarouselSlide(3, 4, 'next');
  assert.deepEqual(wrapForward, { nextIndex: 0, direction: 1 });

  const wrapBackward = computeNextCarouselSlide(0, 4, 'prev');
  assert.deepEqual(wrapBackward, { nextIndex: 3, direction: -1 });

  const directJump = computeNextCarouselSlide(1, 4, 3);
  assert.deepEqual(directJump, { nextIndex: 3, direction: 1 });
});

test('shouldAutoplayCarouselVideo enforces viewport presence, user pause state, and reduced-motion preferences', () => {
  assert.equal(
    shouldAutoplayCarouselVideo({
      isInViewport: true,
      isUserPaused: false,
      prefersReducedMotion: false,
      hasVideoError: false,
    }),
    true
  );

  // Must pause when outside viewport
  assert.equal(
    shouldAutoplayCarouselVideo({
      isInViewport: false,
      isUserPaused: false,
      prefersReducedMotion: false,
      hasVideoError: false,
    }),
    false
  );

  // Must respect user pause control
  assert.equal(
    shouldAutoplayCarouselVideo({
      isInViewport: true,
      isUserPaused: true,
      prefersReducedMotion: false,
      hasVideoError: false,
    }),
    false
  );

  // Must respect prefers-reduced-motion
  assert.equal(
    shouldAutoplayCarouselVideo({
      isInViewport: true,
      isUserPaused: false,
      prefersReducedMotion: true,
      hasVideoError: false,
    }),
    false
  );
});
