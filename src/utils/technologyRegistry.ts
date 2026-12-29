/**
 * Pure technology icon metadata registry (no JSX / DOM dependency so it can be unit-tested in Node).
 * Maps every supported programming language, framework, database, tool, mobile, design,
 * 3D, video, AI/ML, robotics, SEO, project management, DevOps, and communication technology
 * to its verified Simple Icons / FA6 / Custom Brand SVG / Lucide identifier and official brand color.
 */

export type TechIconProvider = 'simple-icons' | 'fa6' | 'lucide' | 'custom-svg' | 'custom-image';

export interface TechIconMeta {
  key: string;
  label: string;
  provider: TechIconProvider;
  iconKey: string;
  brandColor: string;
  darkBgColor?: string;
  category: string;
  aliases: string[];
}

export const TECHNOLOGY_ICON_CATALOG: TechIconMeta[] = [
  // 1. Programming & Development
  {
    key: 'vs-code',
    label: 'VS Code',
    provider: 'custom-svg',
    iconKey: 'BrandVSCode',
    brandColor: '#007ACC',
    darkBgColor: '#071E33',
    category: 'Programming & Development',
    aliases: ['vs code', 'vscode', 'visual studio code', 'vs-code'],
  },
  {
    key: 'acode',
    label: 'Acode',
    provider: 'custom-svg',
    iconKey: 'BrandAcode',
    brandColor: '#38BDF8',
    darkBgColor: '#081C2E',
    category: 'Programming & Development',
    aliases: ['acode', 'acode editor', 'acode ide'],
  },
  {
    key: 'android-studio',
    label: 'Android Studio',
    provider: 'custom-svg',
    iconKey: 'BrandAndroidStudio',
    brandColor: '#3DDC84',
    darkBgColor: '#0A2618',
    category: 'Programming & Development',
    aliases: ['android studio', 'android-studio', 'androidstudio'],
  },
  {
    key: 'html5',
    label: 'HTML5',
    provider: 'simple-icons',
    iconKey: 'SiHtml5',
    brandColor: '#E34F26',
    category: 'Programming & Development',
    aliases: ['html', 'html5', 'filecode2'],
  },
  {
    key: 'css3',
    label: 'CSS3',
    provider: 'simple-icons',
    iconKey: 'SiCss',
    brandColor: '#1572B6',
    category: 'Programming & Development',
    aliases: ['css', 'css3'],
  },
  {
    key: 'javascript',
    label: 'JavaScript',
    provider: 'simple-icons',
    iconKey: 'SiJavascript',
    brandColor: '#F7DF1E',
    darkBgColor: '#1A1A00',
    category: 'Programming & Development',
    aliases: ['js', 'javascript', 'ecmascript', 'braces'],
  },
  {
    key: 'typescript',
    label: 'TypeScript',
    provider: 'simple-icons',
    iconKey: 'SiTypescript',
    brandColor: '#3178C6',
    category: 'Programming & Development',
    aliases: ['ts', 'typescript'],
  },
  {
    key: 'python',
    label: 'Python',
    provider: 'simple-icons',
    iconKey: 'SiPython',
    brandColor: '#3776AB',
    category: 'Programming & Development',
    aliases: ['py', 'python', 'python for ml', 'python-for-ml'],
  },
  {
    key: 'cpp',
    label: 'C++',
    provider: 'simple-icons',
    iconKey: 'SiCplusplus',
    brandColor: '#00599C',
    category: 'Programming & Development',
    aliases: ['c++', 'cpp', 'cplusplus', 'c/c++'],
  },
  {
    key: 'c',
    label: 'C',
    provider: 'simple-icons',
    iconKey: 'SiC',
    brandColor: '#A8B9CC',
    category: 'Programming & Development',
    aliases: ['c', 'c language', 'ansi c'],
  },
  {
    key: 'sql',
    label: 'SQL',
    provider: 'lucide',
    iconKey: 'Database',
    brandColor: '#38BDF8',
    category: 'Programming & Development',
    aliases: ['sql', 'structured query language'],
  },
  {
    key: 'csharp',
    label: 'C#',
    provider: 'simple-icons',
    iconKey: 'SiSharp',
    brandColor: '#512BD4',
    category: 'Programming & Development',
    aliases: ['c#', 'csharp', 'c-sharp', 'dotnet'],
  },
  {
    key: 'java',
    label: 'Java',
    provider: 'fa6',
    iconKey: 'FaJava',
    brandColor: '#ED8B00',
    category: 'Programming & Development',
    aliases: ['java', 'openjdk', 'coffee'],
  },

  // 2. Frontend & Backend
  {
    key: 'react',
    label: 'React',
    provider: 'simple-icons',
    iconKey: 'SiReact',
    brandColor: '#61DAFB',
    darkBgColor: '#0B192C',
    category: 'Frontend & Backend',
    aliases: ['react', 'react.js', 'reactjs', 'atom'],
  },
  {
    key: 'nodejs',
    label: 'Node.js',
    provider: 'custom-svg',
    iconKey: 'BrandNodejs',
    brandColor: '#5FA04E',
    darkBgColor: '#0E2411',
    category: 'Frontend & Backend',
    aliases: ['node', 'node.js', 'nodejs', 'node js'],
  },
  {
    key: 'vite',
    label: 'Vite',
    provider: 'simple-icons',
    iconKey: 'SiVite',
    brandColor: '#646CFF',
    category: 'Frontend & Backend',
    aliases: ['vite', 'vitejs', 'zap'],
  },
  {
    key: 'tailwind-css',
    label: 'Tailwind CSS',
    provider: 'simple-icons',
    iconKey: 'SiTailwindcss',
    brandColor: '#06B6D4',
    category: 'Frontend & Backend',
    aliases: ['tailwind', 'tailwindcss', 'tailwind css', 'wind'],
  },
  {
    key: 'framer-motion',
    label: 'Framer Motion',
    provider: 'simple-icons',
    iconKey: 'SiFramer',
    brandColor: '#0055FF',
    category: 'Frontend & Backend',
    aliases: ['framer', 'framer motion', 'framer-motion', 'motion'],
  },
  {
    key: 'responsive-ui',
    label: 'Responsive UI',
    provider: 'lucide',
    iconKey: 'MonitorSmartphone',
    brandColor: '#76B900',
    category: 'Frontend & Backend',
    aliases: ['responsive ui', 'responsive-ui', 'responsive design', 'lucide react', 'lucide-react'],
  },
  {
    key: 'rest-api',
    label: 'REST APIs',
    provider: 'lucide',
    iconKey: 'Webhook',
    brandColor: '#10B981',
    category: 'Frontend & Backend',
    aliases: ['rest', 'rest api', 'rest apis', 'rest-api', 'rest-apis', 'api', 'api development', 'network'],
  },

  // 3. Database & Cloud
  {
    key: 'supabase',
    label: 'Supabase',
    provider: 'simple-icons',
    iconKey: 'SiSupabase',
    brandColor: '#3ECF8E',
    category: 'Database & Cloud',
    aliases: ['supabase'],
  },
  {
    key: 'firebase',
    label: 'Firebase',
    provider: 'simple-icons',
    iconKey: 'SiFirebase',
    brandColor: '#FFCA28',
    darkBgColor: '#2B1F00',
    category: 'Database & Cloud',
    aliases: ['firebase', 'flame'],
  },
  {
    key: 'postgresql',
    label: 'PostgreSQL',
    provider: 'simple-icons',
    iconKey: 'SiPostgresql',
    brandColor: '#4169E1',
    category: 'Database & Cloud',
    aliases: ['postgres', 'postgresql', 'sql', 'server'],
  },
  {
    key: 'authentication',
    label: 'Authentication',
    provider: 'lucide',
    iconKey: 'KeyRound',
    brandColor: '#8CE000',
    category: 'Database & Cloud',
    aliases: ['auth', 'authentication', 'jwt', 'oauth', 'keyround'],
  },
  {
    key: 'database-management',
    label: 'Database Management',
    provider: 'lucide',
    iconKey: 'Database',
    brandColor: '#22C55E',
    category: 'Database & Cloud',
    aliases: ['database', 'database management', 'database-management', 'rls', 'row-level security', 'shieldcheck'],
  },

  // 4. Graphic Design & Branding
  {
    key: 'adobe-photoshop',
    label: 'Adobe Photoshop',
    provider: 'custom-svg',
    iconKey: 'BrandPhotoshop',
    brandColor: '#31A8FF',
    darkBgColor: '#001E36',
    category: 'Graphic Design & Branding',
    aliases: ['adobe photoshop', 'photoshop', 'ps', 'adobe-photoshop'],
  },
  {
    key: 'adobe-illustrator',
    label: 'Adobe Illustrator',
    provider: 'custom-svg',
    iconKey: 'BrandIllustrator',
    brandColor: '#FF9A00',
    darkBgColor: '#330000',
    category: 'Graphic Design & Branding',
    aliases: ['adobe illustrator', 'illustrator', 'ai design', 'adobe-illustrator'],
  },
  {
    key: 'coreldraw',
    label: 'CorelDRAW',
    provider: 'simple-icons',
    iconKey: 'SiCoreldraw',
    brandColor: '#008A00',
    category: 'Graphic Design & Branding',
    aliases: ['coreldraw', 'corel draw', 'corel'],
  },
  {
    key: 'canva',
    label: 'Canva',
    provider: 'custom-svg',
    iconKey: 'BrandCanva',
    brandColor: '#00C4CC',
    darkBgColor: '#04272B',
    category: 'Graphic Design & Branding',
    aliases: ['canva', 'canva pro'],
  },
  {
    key: 'affinity-designer',
    label: 'Affinity Designer',
    provider: 'lucide',
    iconKey: 'Layers',
    brandColor: '#1B72BE',
    category: 'Graphic Design & Branding',
    aliases: ['affinity designer', 'affinity', 'affinity-designer'],
  },
  {
    key: 'graphic-design',
    label: 'Graphic Design',
    provider: 'lucide',
    iconKey: 'PenTool',
    brandColor: '#EC4899',
    category: 'Graphic Design & Branding',
    aliases: ['graphic design', 'graphic-design', 'pentool', 'palette'],
  },

  // 5. UI/UX & Product Design
  {
    key: 'figma',
    label: 'Figma',
    provider: 'simple-icons',
    iconKey: 'SiFigma',
    brandColor: '#F24E1E',
    category: 'UI/UX & Product Design',
    aliases: ['figma'],
  },
  {
    key: 'ui-ux-design',
    label: 'UI/UX Design',
    provider: 'lucide',
    iconKey: 'LayoutGrid',
    brandColor: '#8B5CF6',
    category: 'UI/UX & Product Design',
    aliases: ['ui/ux', 'ui/ux design', 'ui-ux-design', 'ui design', 'ux design'],
  },
  {
    key: 'android',
    label: 'Android',
    provider: 'simple-icons',
    iconKey: 'SiAndroid',
    brandColor: '#3DDC84',
    category: 'UI/UX & Product Design',
    aliases: ['android', 'android development', 'android-development'],
  },
  {
    key: 'pwa',
    label: 'PWA',
    provider: 'simple-icons',
    iconKey: 'SiPwa',
    brandColor: '#5A0FC8',
    category: 'UI/UX & Product Design',
    aliases: ['pwa', 'pwa development', 'pwa-development', 'android & pwa'],
  },
  {
    key: 'apk',
    label: 'APK',
    provider: 'lucide',
    iconKey: 'PackageCheck',
    brandColor: '#3DDC84',
    category: 'UI/UX & Product Design',
    aliases: ['apk', 'apk/aab', 'apk-aab-concepts'],
  },
  {
    key: 'aab',
    label: 'AAB',
    provider: 'lucide',
    iconKey: 'Boxes',
    brandColor: '#22C55E',
    category: 'UI/UX & Product Design',
    aliases: ['aab'],
  },
  {
    key: 'mobile-ui',
    label: 'Mobile UI',
    provider: 'lucide',
    iconKey: 'Smartphone',
    brandColor: '#3DDC84',
    category: 'UI/UX & Product Design',
    aliases: ['mobile ui', 'mobile-ui', 'smartphone'],
  },

  // 6. 3D Modeling & Visualization
  {
    key: 'blender',
    label: 'Blender',
    provider: 'simple-icons',
    iconKey: 'SiBlender',
    brandColor: '#EA7600',
    category: '3D Modeling & Visualization',
    aliases: ['blender', 'blender 3d'],
  },
  {
    key: '3d-modeling',
    label: '3D Modeling',
    provider: 'simple-icons',
    iconKey: 'SiBlender',
    brandColor: '#EA7600',
    category: '3D Modeling & Visualization',
    aliases: ['3d', '3d modeling', '3d-modeling', 'box'],
  },

  // 7. Game Development
  {
    key: 'unity',
    label: 'Unity',
    provider: 'simple-icons',
    iconKey: 'SiUnity',
    brandColor: '#FFFFFF',
    darkBgColor: '#18181B',
    category: 'Game Development',
    aliases: ['unity', 'unity 3d', 'unity engine'],
  },
  {
    key: 'unreal-engine',
    label: 'Unreal Engine',
    provider: 'simple-icons',
    iconKey: 'SiUnrealengine',
    brandColor: '#FFFFFF',
    darkBgColor: '#0E1128',
    category: 'Game Development',
    aliases: ['unreal engine', 'unreal', 'ue5', 'unreal-engine'],
  },

  // 8. Video Editing & Motion Graphics
  {
    key: 'adobe-after-effects',
    label: 'Adobe After Effects',
    provider: 'custom-svg',
    iconKey: 'BrandAfterEffects',
    brandColor: '#9999FF',
    darkBgColor: '#00005B',
    category: 'Video Editing & Motion Graphics',
    aliases: ['adobe after effects', 'after effects', 'ae', 'adobe-after-effects'],
  },
  {
    key: 'adobe-premiere-pro',
    label: 'Adobe Premiere Pro',
    provider: 'custom-svg',
    iconKey: 'BrandPremierePro',
    brandColor: '#9999FF',
    darkBgColor: '#2A0634',
    category: 'Video Editing & Motion Graphics',
    aliases: ['adobe premiere pro', 'premiere pro', 'premiere', 'pr', 'adobe-premiere-pro'],
  },
  {
    key: 'capcut',
    label: 'CapCut',
    provider: 'custom-svg',
    iconKey: 'BrandCapCut',
    brandColor: '#00F0FF',
    darkBgColor: '#111827',
    category: 'Video Editing & Motion Graphics',
    aliases: ['capcut', 'cap cut', 'cap-cut'],
  },
  {
    key: 'davinci-resolve',
    label: 'DaVinci Resolve',
    provider: 'custom-svg',
    iconKey: 'BrandDaVinciResolve',
    brandColor: '#38BDF8',
    darkBgColor: '#0F172A',
    category: 'Video Editing & Motion Graphics',
    aliases: ['davinci resolve', 'davinci', 'resolve', 'davinci-resolve'],
  },
  {
    key: 'motion-design',
    label: 'Motion Design',
    provider: 'lucide',
    iconKey: 'Sparkles',
    brandColor: '#A855F7',
    category: 'Video Editing & Motion Graphics',
    aliases: ['motion design', 'motion-design', 'sparkles'],
  },

  // 9. AI & Machine Learning
  {
    key: 'tensorflow',
    label: 'TensorFlow',
    provider: 'custom-svg',
    iconKey: 'BrandTensorFlow',
    brandColor: '#FF6F00',
    darkBgColor: '#2B1400',
    category: 'AI & Machine Learning',
    aliases: ['tensorflow', 'tf', 'tensor flow'],
  },
  {
    key: 'pytorch',
    label: 'PyTorch',
    provider: 'custom-svg',
    iconKey: 'BrandPyTorch',
    brandColor: '#EE4C2C',
    darkBgColor: '#2A0D07',
    category: 'AI & Machine Learning',
    aliases: ['pytorch', 'torch'],
  },
  {
    key: 'opencv',
    label: 'OpenCV',
    provider: 'custom-svg',
    iconKey: 'BrandOpenCV',
    brandColor: '#5C3EE8',
    darkBgColor: '#110C2E',
    category: 'AI & Machine Learning',
    aliases: ['opencv', 'open cv'],
  },
  {
    key: 'artificial-intelligence',
    label: 'Artificial Intelligence',
    provider: 'lucide',
    iconKey: 'BrainCircuit',
    brandColor: '#8CE000',
    category: 'AI & Machine Learning',
    aliases: ['ai', 'artificial intelligence', 'artificial-intelligence', 'braincircuit'],
  },
  {
    key: 'machine-learning',
    label: 'Machine Learning',
    provider: 'lucide',
    iconKey: 'Cpu',
    brandColor: '#10B981',
    category: 'AI & Machine Learning',
    aliases: ['ml', 'machine learning', 'machine-learning', 'linechart'],
  },
  {
    key: 'ai-integration',
    label: 'AI Integration',
    provider: 'lucide',
    iconKey: 'Bot',
    brandColor: '#76B900',
    category: 'AI & Machine Learning',
    aliases: ['ai integration', 'ai-integration', 'ai / ml', 'ai/ml', 'bot'],
  },
  {
    key: 'computer-vision',
    label: 'Computer Vision',
    provider: 'lucide',
    iconKey: 'ScanEye',
    brandColor: '#38BDF8',
    category: 'AI & Machine Learning',
    aliases: ['computer vision', 'computer-vision', 'vision ai', 'scaneye'],
  },

  // 10. Robotics & Electronics
  {
    key: 'arduino-ide',
    label: 'Arduino IDE',
    provider: 'simple-icons',
    iconKey: 'SiArduino',
    brandColor: '#00878F',
    category: 'Robotics & Electronics',
    aliases: ['arduino ide', 'arduino', 'arduino-ide', 'embedded', 'embedded systems', 'embedded-systems'],
  },
  {
    key: 'platformio',
    label: 'PlatformIO',
    provider: 'custom-svg',
    iconKey: 'BrandPlatformIO',
    brandColor: '#FF7F00',
    darkBgColor: '#2B1600',
    category: 'Robotics & Electronics',
    aliases: ['platformio', 'platform io', 'platform-io'],
  },
  {
    key: 'kicad',
    label: 'KiCad',
    provider: 'custom-svg',
    iconKey: 'BrandKiCad',
    brandColor: '#314CB0',
    darkBgColor: '#0B1330',
    category: 'Robotics & Electronics',
    aliases: ['kicad', 'ki cad', 'ki-cad', 'pcb design'],
  },
  {
    key: 'ros',
    label: 'ROS',
    provider: 'custom-svg',
    iconKey: 'BrandROS',
    brandColor: '#22314E',
    darkBgColor: '#0F172A',
    category: 'Robotics & Electronics',
    aliases: ['ros', 'robot operating system', 'ros2'],
  },
  {
    key: 'robotics',
    label: 'Robotics',
    provider: 'lucide',
    iconKey: 'Bot',
    brandColor: '#76B900',
    category: 'Robotics & Electronics',
    aliases: ['robotics'],
  },
  {
    key: 'electronics',
    label: 'Electronics',
    provider: 'lucide',
    iconKey: 'CircuitBoard',
    brandColor: '#F59E0B',
    category: 'Robotics & Electronics',
    aliases: ['electronics', 'circuitboard'],
  },
  {
    key: 'space-engineering',
    label: 'Space Engineering',
    provider: 'lucide',
    iconKey: 'Rocket',
    brandColor: '#38BDF8',
    category: 'Robotics & Electronics',
    aliases: ['space', 'space engineering', 'space-engineering', 'rocket'],
  },
  {
    key: 'satellite-systems',
    label: 'Satellite Systems',
    provider: 'lucide',
    iconKey: 'Satellite',
    brandColor: '#0EA5E9',
    category: 'Robotics & Electronics',
    aliases: ['satellite', 'satellite systems', 'satellite-systems', 'radar'],
  },
  {
    key: 'spacecraft-concepts',
    label: 'Spacecraft Concepts',
    provider: 'lucide',
    iconKey: 'Compass',
    brandColor: '#6366F1',
    category: 'Robotics & Electronics',
    aliases: ['spacecraft', 'spacecraft concepts', 'spacecraft-concepts'],
  },
  {
    key: 'avionics',
    label: 'Avionics',
    provider: 'lucide',
    iconKey: 'Gauge',
    brandColor: '#14B8A6',
    category: 'Robotics & Electronics',
    aliases: ['avionics', 'gauge'],
  },
  {
    key: 'orbital-mechanics',
    label: 'Orbital Mechanics',
    provider: 'lucide',
    iconKey: 'Orbit',
    brandColor: '#8CE000',
    category: 'Robotics & Electronics',
    aliases: ['orbital', 'orbital mechanics', 'orbital-mechanics', 'orbit'],
  },

  // 11. SEO & Digital Marketing
  {
    key: 'google-search-console',
    label: 'Google Search Console',
    provider: 'custom-svg',
    iconKey: 'BrandGoogleSearchConsole',
    brandColor: '#4285F4',
    darkBgColor: '#0B1D3A',
    category: 'SEO & Digital Marketing',
    aliases: ['google search console', 'search console', 'gsc', 'google-search-console'],
  },
  {
    key: 'google-analytics',
    label: 'Google Analytics',
    provider: 'custom-svg',
    iconKey: 'BrandGoogleAnalytics',
    brandColor: '#E37400',
    darkBgColor: '#2B1600',
    category: 'SEO & Digital Marketing',
    aliases: ['google analytics', 'ga4', 'analytics', 'google-analytics'],
  },
  {
    key: 'ahrefs',
    label: 'Ahrefs',
    provider: 'custom-svg',
    iconKey: 'BrandAhrefs',
    brandColor: '#FF8800',
    darkBgColor: '#2B1500',
    category: 'SEO & Digital Marketing',
    aliases: ['ahrefs', 'ahrefs seo'],
  },
  {
    key: 'semrush',
    label: 'Semrush',
    provider: 'custom-svg',
    iconKey: 'BrandSemrush',
    brandColor: '#FF642D',
    darkBgColor: '#2C0E04',
    category: 'SEO & Digital Marketing',
    aliases: ['semrush', 'sem rush'],
  },

  // 12. Project Management & Collaboration
  {
    key: 'trello',
    label: 'Trello',
    provider: 'custom-svg',
    iconKey: 'BrandTrello',
    brandColor: '#0052CC',
    darkBgColor: '#071A3E',
    category: 'Project Management & Collaboration',
    aliases: ['trello'],
  },
  {
    key: 'notion',
    label: 'Notion',
    provider: 'custom-svg',
    iconKey: 'BrandNotion',
    brandColor: '#FFFFFF',
    darkBgColor: '#18181B',
    category: 'Project Management & Collaboration',
    aliases: ['notion', 'notion workspace'],
  },
  {
    key: 'jira',
    label: 'Jira',
    provider: 'custom-svg',
    iconKey: 'BrandJira',
    brandColor: '#0052CC',
    darkBgColor: '#071A3E',
    category: 'Project Management & Collaboration',
    aliases: ['jira', 'atlassian jira'],
  },

  // 13. Version Control & DevOps
  {
    key: 'github',
    label: 'GitHub',
    provider: 'simple-icons',
    iconKey: 'SiGithub',
    brandColor: '#FFFFFF',
    darkBgColor: '#181717',
    category: 'Version Control & DevOps',
    aliases: ['github', 'gh'],
  },
  {
    key: 'git',
    label: 'Git',
    provider: 'simple-icons',
    iconKey: 'SiGit',
    brandColor: '#F05032',
    category: 'Version Control & DevOps',
    aliases: ['git'],
  },
  {
    key: 'docker',
    label: 'Docker',
    provider: 'simple-icons',
    iconKey: 'SiDocker',
    brandColor: '#2496ED',
    category: 'Version Control & DevOps',
    aliases: ['docker'],
  },
  {
    key: 'vercel',
    label: 'Vercel',
    provider: 'custom-svg',
    iconKey: 'BrandVercel',
    brandColor: '#FFFFFF',
    darkBgColor: '#111111',
    category: 'Version Control & DevOps',
    aliases: ['vercel'],
  },
  {
    key: 'netlify',
    label: 'Netlify',
    provider: 'simple-icons',
    iconKey: 'SiNetlify',
    brandColor: '#00C7B7',
    category: 'Version Control & DevOps',
    aliases: ['netlify'],
  },

  // 14. Communication & Productivity
  {
    key: 'slack',
    label: 'Slack',
    provider: 'custom-svg',
    iconKey: 'BrandSlack',
    brandColor: '#E01E5A',
    darkBgColor: '#1F091A',
    category: 'Communication & Productivity',
    aliases: ['slack'],
  },
  {
    key: 'discord',
    label: 'Discord',
    provider: 'custom-svg',
    iconKey: 'BrandDiscord',
    brandColor: '#5865F2',
    darkBgColor: '#111436',
    category: 'Communication & Productivity',
    aliases: ['discord'],
  },
  // 15. Networking & Cloud Infrastructure
  {
    key: 'cloudflare',
    label: 'Cloudflare',
    provider: 'custom-svg',
    iconKey: 'BrandCloudflare',
    brandColor: '#F38020',
    darkBgColor: '#2B1604',
    category: 'Networking & Cloud Infrastructure',
    aliases: ['cloudflare', 'cloudflare cdn', 'cloudflare workers', 'edge cdn'],
  },
  {
    key: 'nginx',
    label: 'Nginx',
    provider: 'custom-svg',
    iconKey: 'BrandNginx',
    brandColor: '#009639',
    darkBgColor: '#042411',
    category: 'Networking & Cloud Infrastructure',
    aliases: ['nginx', 'reverse proxy', 'load balancer'],
  },
  {
    key: 'https-tls',
    label: 'HTTPS / TLS',
    provider: 'lucide',
    iconKey: 'Lock',
    brandColor: '#22C55E',
    category: 'Networking & Cloud Infrastructure',
    aliases: ['https', 'tls', 'ssl', 'ssl/tls', 'https / tls', 'https-tls', 'tls/ssl'],
  },
  {
    key: 'tcp-ip-dns',
    label: 'TCP/IP & DNS',
    provider: 'lucide',
    iconKey: 'Network',
    brandColor: '#38BDF8',
    category: 'Networking & Cloud Infrastructure',
    aliases: ['tcp/ip', 'dns', 'tcp/ip & dns', 'tcp-ip-dns', 'networking', 'routing', 'cdn'],
  },
  {
    key: 'wireguard',
    label: 'WireGuard',
    provider: 'lucide',
    iconKey: 'Shield',
    brandColor: '#E11D48',
    category: 'Networking & Cloud Infrastructure',
    aliases: ['wireguard', 'vpn', 'zero-trust network'],
  },
];

export const DEFAULT_FALLBACK_TECH_META: TechIconMeta = {
  key: 'generic',
  label: 'Technology',
  provider: 'lucide',
  iconKey: 'Code2',
  brandColor: '#76B900',
  category: 'Technology',
  aliases: [],
};

/**
 * Resolves a technology name, slug, or icon identifier to its verified icon metadata.
 * Never throws; always returns a valid fallback if unrecognized.
 */
export function resolveTechnologyIconMeta(
  nameOrIcon?: string | null,
  fallbackIconKey?: string | null
): TechIconMeta {
  const candidates = [nameOrIcon, fallbackIconKey]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.trim().toLowerCase());

  for (const candidate of candidates) {
    // 1. Exact key, label, iconKey, or alias match
    const exact = TECHNOLOGY_ICON_CATALOG.find(
      (item) =>
        item.key === candidate ||
        item.label.toLowerCase() === candidate ||
        item.iconKey.toLowerCase() === candidate ||
        item.aliases.includes(candidate)
    );
    if (exact) return exact;
  }

  // 2. Partial match on specific well-known brands (ordered carefully so "java" doesn't capture "javascript" and "android" doesn't capture "android studio")
  for (const candidate of candidates) {
    if (candidate.includes('android studio') || candidate.includes('android-studio')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'android-studio')!;
    }
    if (candidate.includes('vs code') || candidate.includes('vscode') || candidate.includes('visual studio')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'vs-code')!;
    }
    if (candidate.includes('acode')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'acode')!;
    }
    if (candidate.includes('javascript')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'javascript')!;
    }
    if (candidate.includes('typescript')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'typescript')!;
    }
    if (candidate.includes('node')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'nodejs')!;
    }
    if (candidate.includes('python')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'python')!;
    }
    if (candidate.includes('c++') || candidate.includes('cpp')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'cpp')!;
    }
    if (candidate.includes('c#') || candidate.includes('csharp')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'csharp')!;
    }
    if (candidate.includes('tailwind')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'tailwind-css')!;
    }
    if (candidate.includes('framer')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'framer-motion')!;
    }
    if (candidate.includes('supabase')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'supabase')!;
    }
    if (candidate.includes('postgres')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'postgresql')!;
    }
    if (candidate.includes('firebase')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'firebase')!;
    }
    if (candidate.includes('photoshop')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'adobe-photoshop')!;
    }
    if (candidate.includes('illustrator')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'adobe-illustrator')!;
    }
    if (candidate.includes('after effects') || candidate.includes('after-effects')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'adobe-after-effects')!;
    }
    if (candidate.includes('premiere')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'adobe-premiere-pro')!;
    }
    if (candidate.includes('capcut')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'capcut')!;
    }
    if (candidate.includes('davinci') || candidate.includes('resolve')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'davinci-resolve')!;
    }
    if (candidate.includes('tensorflow')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'tensorflow')!;
    }
    if (candidate.includes('pytorch')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'pytorch')!;
    }
    if (candidate.includes('opencv')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'opencv')!;
    }
    if (candidate.includes('arduino')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'arduino-ide')!;
    }
    if (candidate.includes('platformio')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'platformio')!;
    }
    if (candidate.includes('kicad')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'kicad')!;
    }
    if (candidate.includes('search console')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'google-search-console')!;
    }
    if (candidate.includes('analytics')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'google-analytics')!;
    }
    if (candidate.includes('ahrefs')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'ahrefs')!;
    }
    if (candidate.includes('semrush')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'semrush')!;
    }
    if (candidate.includes('trello')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'trello')!;
    }
    if (candidate.includes('notion')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'notion')!;
    }
    if (candidate.includes('jira')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'jira')!;
    }
    if (candidate.includes('vercel')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'vercel')!;
    }
    if (candidate.includes('slack')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'slack')!;
    }
    if (candidate.includes('discord')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'discord')!;
    }
    if (candidate.includes('android')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'android')!;
    }
    if (candidate.includes('pwa')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'pwa')!;
    }
    if (candidate.includes('figma')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'figma')!;
    }
    if (candidate.includes('github')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'github')!;
    }
    if (candidate.includes('docker')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'docker')!;
    }
    if (candidate.includes('netlify')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'netlify')!;
    }
    if (candidate.includes('react')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'react')!;
    }
    if (candidate.includes('vite')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'vite')!;
    }
    if (candidate.includes('3d')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === '3d-modeling')!;
    }
    if (candidate.includes('space') || candidate.includes('orbit') || candidate.includes('satellite')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'space-engineering')!;
    }
    if (candidate.includes('cloudflare')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'cloudflare')!;
    }
    if (candidate.includes('nginx')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'nginx')!;
    }
    if (candidate.includes('wireguard') || candidate.includes('vpn')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'wireguard')!;
    }
    if (candidate.includes('tls') || candidate.includes('ssl') || candidate.includes('https')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'https-tls')!;
    }
    if (candidate.includes('dns') || candidate.includes('tcp') || candidate.includes('network')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'tcp-ip-dns')!;
    }
    if (candidate.includes('robot')) {
      return TECHNOLOGY_ICON_CATALOG.find((i) => i.key === 'robotics')!;
    }
  }

  return DEFAULT_FALLBACK_TECH_META;
}

export const LEARNING_STATUS_OPTIONS = [
  'Actively Used',
  'Familiar',
  'Planned',
  'Exploring',
  'Learning',
  'Practicing',
  'Building Projects',
  'Experienced',
] as const;

export type LearningStatus = (typeof LEARNING_STATUS_OPTIONS)[number];
