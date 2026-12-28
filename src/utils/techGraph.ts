import type { ConstellationNodeConfig, Project } from '../types/database';

export type TechDomain =
  | 'Development'
  | 'Creative Design'
  | '3D & Games'
  | 'AI & ML'
  | 'Engineering'
  | 'Marketing'
  | 'Management';

export interface ResolvedTechNode extends ConstellationNodeConfig {
  relatedProjects: Array<{ title: string; slug: string }>;
}

export const TECH_CONSTELLATION_DOMAINS: Array<{
  domain: TechDomain;
  color: string;
  lead: string;
}> = [
  { domain: 'Development', color: '#B7FF00', lead: 'Madhu' },
  { domain: 'Creative Design', color: '#EC4899', lead: 'Rocky & Jibon' },
  { domain: '3D & Games', color: '#EA7600', lead: 'Jibon' },
  { domain: 'AI & ML', color: '#38BDF8', lead: 'Madhu' },
  { domain: 'Engineering', color: '#14B8A6', lead: 'Madhu & Jibon' },
  { domain: 'Marketing', color: '#F59E0B', lead: 'Rocky & Madhu' },
  { domain: 'Management', color: '#A855F7', lead: 'Bayazid' },
];

export const DEFAULT_CONSTELLATION_NODES: ConstellationNodeConfig[] = [
  {
    id: 'node-fullstack-web',
    name: 'Full-Stack Web & Cloud Architecture',
    domain: 'Development',
    shortDescription:
      'Production React, TypeScript, and Supabase PostgreSQL web platforms engineered with Row-Level Security and fast edge delivery.',
    relatedSoftware: ['VS Code', 'React', 'TypeScript', 'Node.js', 'Supabase', 'PostgreSQL', 'Vite', 'Tailwind CSS'],
    responsibleMember: 'Madhu',
    responsibleDepartment: 'Programming & SEO Department',
    relatedProjects: [
      { title: 'NITROX Technology Platform', slug: 'nitrox-technologies' },
      { title: 'VYRO Sports', slug: 'vyro-sports' },
    ],
    x: 185,
    y: 135,
    accentColor: '#B7FF00',
    connections: ['node-mobile-pwa', 'node-ui-ux-systems', 'node-technical-seo', 'node-devops-security'],
    is_published: true,
    display_order: 1,
  },
  {
    id: 'node-mobile-pwa',
    name: 'Android & Installable PWA Engineering',
    domain: 'Development',
    shortDescription:
      'Mobile application development, APK/AAB packaging, and offline-ready Progressive Web Applications.',
    relatedSoftware: ['Android Studio', 'Acode', 'Android', 'PWA', 'Firebase', 'React'],
    responsibleMember: 'Madhu',
    responsibleDepartment: 'Programming & SEO Department',
    relatedProjects: [
      { title: 'FormulaX Pro', slug: 'formulax-pro' },
      { title: 'VYRO Sports', slug: 'vyro-sports' },
    ],
    x: 140,
    y: 285,
    accentColor: '#B7FF00',
    connections: ['node-fullstack-web', 'node-ui-ux-systems', 'node-embedded-robotics'],
    is_published: true,
    display_order: 2,
  },
  {
    id: 'node-ui-ux-systems',
    name: 'UI/UX & Product Design Systems',
    domain: 'Creative Design',
    shortDescription:
      'High-contrast dark glassmorphism interfaces, interactive wireframes, and component design tokens across desktop and mobile.',
    relatedSoftware: ['Figma', 'Framer Motion', 'Tailwind CSS', 'Adobe Photoshop'],
    responsibleMember: 'Jibon',
    responsibleDepartment: 'Founder & Creative / 3D / Game / UI-UX',
    relatedProjects: [
      { title: 'NITROX Technology Platform', slug: 'nitrox-technologies' },
      { title: 'FormulaX Pro', slug: 'formulax-pro' },
    ],
    x: 380,
    y: 120,
    accentColor: '#EC4899',
    connections: ['node-fullstack-web', 'node-brand-identity', 'node-3d-spatial', 'node-motion-video'],
    is_published: true,
    display_order: 3,
  },
  {
    id: 'node-brand-identity',
    name: 'Brand Identity & Visual Graphics',
    domain: 'Creative Design',
    shortDescription:
      'Vector brand systems, commercial key art, social creative kits, and campaign collateral.',
    relatedSoftware: ['Adobe Photoshop', 'Adobe Illustrator', 'CorelDRAW', 'Canva'],
    responsibleMember: 'Rocky',
    responsibleDepartment: 'Marketing & Graphic Design Department',
    relatedProjects: [
      { title: 'VYRO Sports', slug: 'vyro-sports' },
      { title: 'NITROX Technology Platform', slug: 'nitrox-technologies' },
    ],
    x: 350,
    y: 260,
    accentColor: '#F472B6',
    connections: ['node-ui-ux-systems', 'node-motion-video', 'node-digital-marketing'],
    is_published: true,
    display_order: 4,
  },
  {
    id: 'node-motion-video',
    name: 'Video Editing & Motion Graphics',
    domain: 'Creative Design',
    shortDescription:
      'Cinematic brand intros, visual effects compositing, color grading, and short-form promotional video production.',
    relatedSoftware: ['Adobe After Effects', 'Adobe Premiere Pro', 'CapCut', 'DaVinci Resolve'],
    responsibleMember: 'Rocky',
    responsibleDepartment: 'Marketing & Graphic Design Department',
    relatedProjects: [
      { title: 'CZ Disaster Defense City', slug: 'cz-disaster-defense-city' },
      { title: 'VYRO Sports', slug: 'vyro-sports' },
    ],
    x: 390,
    y: 405,
    accentColor: '#E879F9',
    connections: ['node-brand-identity', 'node-3d-spatial', 'node-digital-marketing'],
    is_published: true,
    display_order: 5,
  },
  {
    id: 'node-3d-spatial',
    name: '3D Modeling & Architectural Visualization',
    domain: '3D & Games',
    shortDescription:
      'Hard-surface 3D modeling, futuristic cityscapes, PBR texturing, and spatial lighting studies.',
    relatedSoftware: ['Blender', 'Unreal Engine', 'Adobe After Effects', 'Adobe Photoshop'],
    responsibleMember: 'Jibon',
    responsibleDepartment: 'Founder & Creative / 3D / Game / UI-UX',
    relatedProjects: [
      { title: 'CZ Disaster Defense City', slug: 'cz-disaster-defense-city' },
      { title: 'NITROX 3D & Interactive Game HUD System', slug: 'nitrox-3d-interactive-showcase' },
    ],
    x: 565,
    y: 155,
    accentColor: '#EA7600',
    connections: ['node-ui-ux-systems', 'node-game-dev', 'node-motion-video'],
    is_published: true,
    display_order: 6,
  },
  {
    id: 'node-game-dev',
    name: 'Interactive Game Worlds & Tactical HUD/UI',
    domain: '3D & Games',
    shortDescription:
      'Real-time 3D environments, tactical game HUD interfaces, and gameplay mechanics prototyping.',
    relatedSoftware: ['Unity', 'Unreal Engine', 'Blender', 'C#', 'C++'],
    responsibleMember: 'Jibon',
    responsibleDepartment: 'Founder & Creative / 3D / Game / UI-UX',
    relatedProjects: [
      { title: 'NITROX 3D & Interactive Game HUD System', slug: 'nitrox-3d-interactive-showcase' },
      { title: 'CZ Disaster Defense City', slug: 'cz-disaster-defense-city' },
    ],
    x: 585,
    y: 310,
    accentColor: '#FB923C',
    connections: ['node-3d-spatial', 'node-ai-vision', 'node-embedded-robotics'],
    is_published: true,
    display_order: 7,
  },
  {
    id: 'node-ai-vision',
    name: 'AI Automation & Computer Vision',
    domain: 'AI & ML',
    shortDescription:
      'Python machine learning workflows, computer vision object detection, and intelligent analytical data tools.',
    relatedSoftware: ['Python', 'TensorFlow', 'PyTorch', 'OpenCV'],
    responsibleMember: 'Madhu',
    responsibleDepartment: 'Programming & SEO Department',
    relatedProjects: [
      { title: 'FormulaX Pro', slug: 'formulax-pro' },
      { title: 'NITROX Technology Platform', slug: 'nitrox-technologies' },
    ],
    x: 760,
    y: 135,
    accentColor: '#38BDF8',
    connections: ['node-game-dev', 'node-embedded-robotics', 'node-fullstack-web'],
    is_published: true,
    display_order: 8,
  },
  {
    id: 'node-embedded-robotics',
    name: 'Robotics, Embedded Systems & PCB Design',
    domain: 'Engineering',
    shortDescription:
      'Microcontroller C/C++ firmware, sensor telemetry, schematic capture, and autonomous robotics concepts.',
    relatedSoftware: ['Arduino IDE', 'PlatformIO', 'KiCad', 'ROS', 'C++', 'Python'],
    responsibleMember: 'Madhu',
    responsibleDepartment: 'Programming & SEO Department',
    relatedProjects: [
      { title: 'FormulaX Pro', slug: 'formulax-pro' },
      { title: 'CZ Disaster Defense City', slug: 'cz-disaster-defense-city' },
    ],
    x: 785,
    y: 285,
    accentColor: '#14B8A6',
    connections: ['node-ai-vision', 'node-mobile-pwa', 'node-game-dev'],
    is_published: true,
    display_order: 9,
  },
  {
    id: 'node-technical-seo',
    name: 'Technical SEO & Search Intelligence',
    domain: 'Marketing',
    shortDescription:
      'Schema.org structured data, Core Web Vitals optimization, backlink auditing, and organic keyword growth.',
    relatedSoftware: ['Google Search Console', 'Google Analytics', 'Ahrefs', 'Semrush'],
    responsibleMember: 'Madhu',
    responsibleDepartment: 'Programming & SEO Department',
    relatedProjects: [
      { title: 'NITROX Technology Platform', slug: 'nitrox-technologies' },
      { title: 'VYRO Sports', slug: 'vyro-sports' },
    ],
    x: 220,
    y: 425,
    accentColor: '#F59E0B',
    connections: ['node-fullstack-web', 'node-digital-marketing'],
    is_published: true,
    display_order: 10,
  },
  {
    id: 'node-digital-marketing',
    name: 'Digital Campaign Growth & Analytics',
    domain: 'Marketing',
    shortDescription:
      'Multi-channel social campaign execution, audience conversion tracking, and creative performance analytics.',
    relatedSoftware: ['Google Analytics', 'Semrush', 'Canva', 'CapCut'],
    responsibleMember: 'Rocky',
    responsibleDepartment: 'Marketing & Graphic Design Department',
    relatedProjects: [
      { title: 'VYRO Sports', slug: 'vyro-sports' },
      { title: 'NITROX Technology Platform', slug: 'nitrox-technologies' },
    ],
    x: 560,
    y: 440,
    accentColor: '#FBBF24',
    connections: ['node-technical-seo', 'node-brand-identity', 'node-motion-video', 'node-project-delivery'],
    is_published: true,
    display_order: 11,
  },
  {
    id: 'node-project-delivery',
    name: 'Agile Project Management & Client Delivery',
    domain: 'Management',
    shortDescription:
      'Sprint planning, milestone tracking, quotation orchestration, and cross-department delivery governance.',
    relatedSoftware: ['Trello', 'Notion', 'Jira', 'Slack', 'Discord'],
    responsibleMember: 'Bayazid',
    responsibleDepartment: 'Project Management & Cybersecurity Department',
    relatedProjects: [
      { title: 'NITROX Technology Platform', slug: 'nitrox-technologies' },
      { title: 'FormulaX Pro', slug: 'formulax-pro' },
    ],
    x: 810,
    y: 425,
    accentColor: '#A855F7',
    connections: ['node-digital-marketing', 'node-devops-security'],
    is_published: true,
    display_order: 12,
  },
  {
    id: 'node-devops-security',
    name: 'DevOps, Version Control & Security Auditing',
    domain: 'Management',
    shortDescription:
      'Zero-trust RLS policy auditing, GitHub CI/CD pipelines, containerization, and global cloud deployments.',
    relatedSoftware: ['GitHub', 'Git', 'Docker', 'Vercel', 'Netlify', 'Supabase'],
    responsibleMember: 'Bayazid',
    responsibleDepartment: 'Project Management & Cybersecurity Department',
    relatedProjects: [
      { title: 'NITROX Technology Platform', slug: 'nitrox-technologies' },
      { title: 'VYRO Sports', slug: 'vyro-sports' },
    ],
    x: 900,
    y: 220,
    accentColor: '#C084FC',
    connections: ['node-fullstack-web', 'node-project-delivery', 'node-ai-vision'],
    is_published: true,
    display_order: 13,
  },
];

const LEGACY_SLUG_ALIASES: Record<string, string> = {
  'nitrox-technology-platform': 'nitrox-technologies',
  'cz-futuristic-city': 'cz-disaster-defense-city',
  'cyber-tactical-arena': 'nitrox-3d-interactive-showcase',
};

/**
 * Resolves valid constellation nodes from CMS settings with verified project slug mapping
 * and clean defaults if Admin has not customized constellation nodes yet.
 */
export function resolveConstellationNodes(
  configuredNodes: ConstellationNodeConfig[] | null | undefined,
  publishedProjects: Project[] = []
): ResolvedTechNode[] {
  const source =
    Array.isArray(configuredNodes) && configuredNodes.length > 0
      ? configuredNodes.filter((n) => n.is_published !== false)
      : DEFAULT_CONSTELLATION_NODES;

  const projectBySlug = new Map<string, Project>();
  const projectByName = new Map<string, Project>();
  for (const p of publishedProjects) {
    if (p.slug) projectBySlug.set(p.slug.toLowerCase(), p);
    if (p.name) projectByName.set(p.name.toLowerCase(), p);
  }

  return [...source]
    .sort((a, b) => (a.display_order || 99) - (b.display_order || 99))
    .map((node) => {
      const normalizedProjects = (node.relatedProjects || []).map((proj) => {
        const canonicalSlug =
          LEGACY_SLUG_ALIASES[proj.slug.toLowerCase()] || proj.slug;
        const matched =
          projectBySlug.get(canonicalSlug.toLowerCase()) ||
          projectByName.get(proj.title.toLowerCase());
        return matched
          ? { title: matched.name, slug: matched.slug }
          : { title: proj.title, slug: canonicalSlug };
      });

      return {
        ...node,
        x: Math.min(940, Math.max(60, Number(node.x) || 500)),
        y: Math.min(460, Math.max(60, Number(node.y) || 260)),
        accentColor: node.accentColor || '#B7FF00',
        relatedSoftware: Array.isArray(node.relatedSoftware) ? node.relatedSoftware : [],
        connections: Array.isArray(node.connections) ? node.connections : [],
        relatedProjects: normalizedProjects,
      };
    });
}

/**
 * Computes next/prev node ID cleanly within the active filtered list so keyboard
 * users and mobile Prev/Next controls never jump out of domain scope.
 */
export function getAdjacentNodeId(
  nodes: ConstellationNodeConfig[],
  currentId: string,
  direction: 1 | -1
): string | null {
  if (nodes.length === 0) return null;
  const idx = nodes.findIndex((n) => n.id === currentId);
  if (idx === -1) return nodes[0].id;
  const nextIdx = (idx + direction + nodes.length) % nodes.length;
  return nodes[nextIdx].id;
}
