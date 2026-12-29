import React, { memo } from 'react';
import { validateAndSanitizeSvg, sanitizeImageSrc } from '../utils/svgSanitizer';
import {
  SiAndroid,
  SiArduino,
  SiBlender,
  SiC,
  SiCoreldraw,
  SiCplusplus,
  SiCss,
  SiDocker,
  SiFigma,
  SiFirebase,
  SiFramer,
  SiGit,
  SiGithub,
  SiHtml5,
  SiJavascript,
  SiNetlify,
  SiPostgresql,
  SiPwa,
  SiPython,
  SiReact,
  SiSharp,
  SiSupabase,
  SiTailwindcss,
  SiTypescript,
  SiUnity,
  SiUnrealengine,
  SiVite,
  FaDiscord,
  FaFacebook,
  FaGithub,
  FaInstagram,
  FaJava,
  FaLinkedin,
  FaPinterest,
  FaTelegram,
  FaTiktok,
  FaWhatsapp,
  FaXTwitter,
  FaYoutube,
} from './brandVectorIcons';
import {
  Bot,
  Boxes,
  BrainCircuit,
  CircuitBoard,
  Code2,
  Compass,
  Cpu,
  Database,
  Film,
  Gauge,
  Globe,
  Image,
  KeyRound,
  Layers,
  LayoutGrid,
  Lock,
  Mail,
  MessageCircle,
  MonitorSmartphone,
  Network,
  Orbit,
  PackageCheck,
  PenTool,
  Phone,
  Rocket,
  Satellite,
  ScanEye,
  Shield,
  Smartphone,
  Sparkles,
  TerminalSquare,
  Webhook,
} from 'lucide-react';
import {
  resolveTechnologyIconMeta,
  TECHNOLOGY_ICON_CATALOG,
  type TechIconMeta,
  type TechIconProvider,
} from '../utils/technologyRegistry';

export {
  resolveTechnologyIconMeta,
  TECHNOLOGY_ICON_CATALOG,
  type TechIconMeta,
  type TechIconProvider,
};

type IconComponentType = React.ComponentType<{
  size?: number | string;
  color?: string;
  className?: string;
  style?: React.CSSProperties;
}>;

/**
 * Authentic custom SVG vector logos for brand icons not bundled in react-icons/si
 * or requiring multi-tone high-contrast brand glyphs on dark glass surfaces.
 */
const CUSTOM_BRAND_SVGS: Record<string, IconComponentType> = {
  BrandVSCode: ({ size = 22, color = '#007ACC', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <path
        d="M17.58 2.26L9.31 9.83 4.35 6.08 2.25 7.14v9.72l2.1 1.06 4.96-3.75 8.27 7.57 4.17-2.04V4.3L17.58 2.26zm-.08 14.37L11.88 12l5.62-4.63v9.26zM4.5 14.35V9.65L7.55 12 4.5 14.35z"
        fill={color}
      />
    </svg>
  ),
  BrandAcode: ({ size = 22, color = '#38BDF8', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="2.5" y="2.5" width="19" height="19" rx="4.5" stroke={color} strokeWidth="1.8" fill="rgba(56,189,248,0.12)" />
      <path d="M8.5 8.5L5 12l3.5 3.5M15.5 8.5L19 12l-3.5 3.5M13.2 7.5l-2.4 9" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  BrandAndroidStudio: ({ size = 22, color = '#3DDC84', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <circle cx="12" cy="11" r="7.5" stroke={color} strokeWidth="1.8" fill="rgba(61,220,132,0.1)" />
      <path d="M12 4.5v4M9 14l-3 6.5M15 14l3 6.5M8.2 16.5h7.6" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="11" r="2.3" fill={color} />
    </svg>
  ),
  BrandNodejs: ({ size = 22, color = '#5FA04E', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <path
        d="M12 2L3.5 6.9v10.2L12 22l8.5-4.9V6.9L12 2zm3.8 13.7c0 1.4-1.1 2.2-2.8 2.2-1.5 0-2.5-.6-2.8-1.7l1.5-.9c.2.6.7.9 1.3.9.7 0 1.1-.3 1.1-.9V8.2h1.7v7.5z"
        fill={color}
      />
    </svg>
  ),
  BrandPhotoshop: ({ size = 22, color = '#31A8FF', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="2" y="2" width="20" height="20" rx="4.2" fill="#001E36" stroke={color} strokeWidth="1.8" />
      <text x="5.2" y="16.2" fill={color} fontSize="10.5" fontWeight="800" fontFamily="system-ui, sans-serif">Ps</text>
    </svg>
  ),
  BrandIllustrator: ({ size = 22, color = '#FF9A00', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="2" y="2" width="20" height="20" rx="4.2" fill="#330000" stroke={color} strokeWidth="1.8" />
      <text x="5.6" y="16.2" fill={color} fontSize="10.5" fontWeight="800" fontFamily="system-ui, sans-serif">Ai</text>
    </svg>
  ),
  BrandCanva: ({ size = 22, color = '#00C4CC', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <circle cx="12" cy="12" r="9.5" fill="#04272B" stroke={color} strokeWidth="1.8" />
      <path
        d="M15.6 9.2A4.4 4.4 0 1015.6 15"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  ),
  BrandAfterEffects: ({ size = 22, color = '#9999FF', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="2" y="2" width="20" height="20" rx="4.2" fill="#00005B" stroke={color} strokeWidth="1.8" />
      <text x="4.8" y="16.2" fill={color} fontSize="10.2" fontWeight="800" fontFamily="system-ui, sans-serif">Ae</text>
    </svg>
  ),
  BrandPremierePro: ({ size = 22, color = '#9999FF', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="2" y="2" width="20" height="20" rx="4.2" fill="#2A0634" stroke={color} strokeWidth="1.8" />
      <text x="5.5" y="16.2" fill={color} fontSize="10.5" fontWeight="800" fontFamily="system-ui, sans-serif">Pr</text>
    </svg>
  ),
  BrandCapCut: ({ size = 22, color = '#00F0FF', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="2.5" y="4.5" width="19" height="15" rx="3.5" stroke={color} strokeWidth="1.7" />
      <path d="M6.5 8.5l11 7M17.5 8.5l-11 7" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  ),
  BrandDaVinciResolve: ({ size = 22, color = '#38BDF8', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <circle cx="12" cy="7.2" r="3.6" fill="#38BDF8" />
      <circle cx="7.6" cy="15.4" r="3.6" fill="#22C55E" />
      <circle cx="16.4" cy="15.4" r="3.6" fill="#F43F5E" />
      <circle cx="12" cy="12.5" r="2.1" fill={color} />
    </svg>
  ),
  BrandTensorFlow: ({ size = 22, color = '#FF6F00', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <path
        d="M12 2L4 6.5v11L8 20v-7.5l4-2.2v11.7l4-2.3v-6.1l2.5 1.4v-3.5L16 10.1V7.5l4 2.3V6.5L12 2z"
        fill={color}
      />
    </svg>
  ),
  BrandPyTorch: ({ size = 22, color = '#EE4C2C', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <path
        d="M12.5 2.5L7.2 7.8a6.8 6.8 0 109.6 0l-1.9 1.9a4.1 4.1 0 11-5.8 0l5.3-5.3-1.9-1.9z"
        fill={color}
      />
      <circle cx="15.6" cy="6.2" r="1.5" fill={color} />
    </svg>
  ),
  BrandOpenCV: ({ size = 22, color = '#5C3EE8', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <circle cx="12" cy="6.8" r="3.6" stroke="#EF4444" strokeWidth="2.2" />
      <circle cx="7.4" cy="15.5" r="3.6" stroke="#22C55E" strokeWidth="2.2" />
      <circle cx="16.6" cy="15.5" r="3.6" stroke={color} strokeWidth="2.2" />
    </svg>
  ),
  BrandPlatformIO: ({ size = 22, color = '#FF7F00', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <circle cx="12" cy="12.5" r="7" stroke={color} strokeWidth="1.9" />
      <circle cx="9.3" cy="11.5" r="1.4" fill={color} />
      <circle cx="14.7" cy="11.5" r="1.4" fill={color} />
      <path d="M8.5 5.5L6.5 3M15.5 5.5L17.5 3M9.5 15.8h5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  BrandKiCad: ({ size = 22, color = '#314CB0', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="2.2" y="2.2" width="19.6" height="19.6" rx="4.2" fill={color} />
      <text x="5.4" y="16.3" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily="system-ui, sans-serif">Ki</text>
      <circle cx="17.2" cy="7.2" r="1.6" fill="#FF7F00" />
    </svg>
  ),
  BrandROS: ({ size = 22, color = '#38BDF8', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      {[6, 12, 18].map((cx) =>
        [6, 12, 18].map((cy) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2" fill={color} />
        ))
      )}
    </svg>
  ),
  BrandGoogleSearchConsole: ({ size = 22, color = '#4285F4', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="2.5" y="4" width="19" height="16" rx="3" stroke={color} strokeWidth="1.8" />
      <circle cx="10.5" cy="11.5" r="3.5" stroke="#34A853" strokeWidth="2" />
      <path d="M13.2 14.2L16.5 17.5" stroke="#FBBC05" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  ),
  BrandGoogleAnalytics: ({ size = 22, color = '#E37400', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="16" y="4" width="4" height="16" rx="2" fill={color} />
      <rect x="10" y="10" width="4" height="10" rx="2" fill="#F9AB00" />
      <circle cx="6" cy="18" r="2.2" fill="#F9AB00" />
    </svg>
  ),
  BrandAhrefs: ({ size = 22, color = '#FF8800', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="2.5" y="2.5" width="19" height="19" rx="4.5" fill="#1F2937" stroke={color} strokeWidth="1.8" />
      <path d="M15.5 16.5V9.8a3.8 3.8 0 10-3.8 3.8h3.8" stroke={color} strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  ),
  BrandSemrush: ({ size = 22, color = '#FF642D', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <path
        d="M13.5 3C9 3 6 6.2 6 10.2c0 3.2 2.1 5.6 5.4 6.6-1.5 1.1-3.3 1.7-5.4 1.7 3.8 2.2 9.2 1.8 12.2-1.4 2.8-3 2.6-8.1-1-11.4-.9 1.6-2.4 2.4-4 2.4 1.2-1.4 1.5-3.2.3-5.1z"
        fill={color}
      />
    </svg>
  ),
  BrandTrello: ({ size = 22, color = '#0052CC', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="3" y="3" width="18" height="18" rx="3.5" fill={color} />
      <rect x="6" y="6" width="4.5" height="11" rx="1.2" fill="#FFFFFF" />
      <rect x="13.5" y="6" width="4.5" height="7" rx="1.2" fill="#FFFFFF" />
    </svg>
  ),
  BrandNotion: ({ size = 22, color = '#FFFFFF', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" stroke={color} strokeWidth="1.8" />
      <path d="M8 16.5V7.5l8 9V7.5" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  BrandJira: ({ size = 22, color = '#2684FF', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <path d="M12 3l8.5 8.5-4.2 4.2L12 11.4 7.7 15.7 3.5 11.5 12 3z" fill={color} />
      <path d="M12 11.4l4.3 4.3L12 20l-4.3-4.3L12 11.4z" fill="#0052CC" />
    </svg>
  ),
  BrandVercel: ({ size = 22, color = '#FFFFFF', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <path d="M12 4L21 19.5H3L12 4z" fill={color} />
    </svg>
  ),
  BrandSlack: ({ size = 22, className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <rect x="10" y="3" width="3.2" height="7.5" rx="1.6" fill="#36C5F0" />
      <rect x="13.5" y="10" width="7.5" height="3.2" rx="1.6" fill="#2EB67D" />
      <rect x="10.8" y="13.5" width="3.2" height="7.5" rx="1.6" fill="#E01E5A" />
      <rect x="3" y="10.8" width="7.5" height="3.2" rx="1.6" fill="#ECB22E" />
    </svg>
  ),
  BrandDiscord: ({ size = 22, color = '#5865F2', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <path
        d="M18.9 5.3A15.5 15.5 0 0015 4c-.2.3-.4.8-.6 1.2a14.4 14.4 0 00-4.8 0C9.4 4.8 9.2 4.3 9 4a15.5 15.5 0 00-3.9 1.3C2.6 9 1.9 12.6 2.2 16.2a15.7 15.7 0 004.8 2.4c.4-.5.7-1.1 1-1.7-.6-.2-1.1-.5-1.6-.8l.4-.3a11.2 11.2 0 0010.4 0l.4.3c-.5.3-1 .6-1.6.8.3.6.6 1.2 1 1.7a15.7 15.7 0 004.8-2.4c.4-4.1-.7-7.7-2.9-10.9zM8.8 13.8c-.9 0-1.7-.8-1.7-1.9 0-1 .8-1.9 1.7-1.9s1.7.8 1.7 1.9c0 1-.8 1.9-1.7 1.9zm6.4 0c-.9 0-1.7-.8-1.7-1.9 0-1 .8-1.9 1.7-1.9s1.7.8 1.7 1.9c0 1-.8 1.9-1.7 1.9z"
        fill={color}
      />
    </svg>
  ),
  BrandCloudflare: ({ size = 22, color = '#F38020', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <path
        d="M17.6 16.8H5.8a3.2 3.2 0 01-.5-6.4 4.6 4.6 0 018.8-1.4 3.4 3.4 0 013.6 2.2 2.8 2.8 0 01-.1 5.6z"
        fill={color}
      />
      <path d="M18.3 11.8l2.7-1.2-1.2 2.8" stroke="#FDBA74" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  BrandNginx: ({ size = 22, color = '#009639', className, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style}>
      <path d="M12 2.2L3.5 7.1v9.8L12 21.8l8.5-4.9V7.1L12 2.2z" fill={color} />
      <path d="M8.5 16V8l7 8V8" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

const SIMPLE_ICONS_MAP: Record<string, IconComponentType> = {
  SiHtml5,
  SiCss,
  SiJavascript,
  SiTypescript,
  SiPython,
  SiCplusplus,
  SiC,
  SiSharp,
  SiReact,
  SiVite,
  SiTailwindcss,
  SiFramer,
  SiSupabase,
  SiPostgresql,
  SiFirebase,
  SiGithub,
  SiGit,
  SiNetlify,
  SiDocker,
  SiAndroid,
  SiPwa,
  SiFigma,
  SiBlender,
  SiCoreldraw,
  SiUnity,
  SiUnrealengine,
  SiArduino,
};

const FA6_ICONS_MAP: Record<string, IconComponentType> = {
  FaJava,
};

const LUCIDE_ICONS_MAP: Record<string, IconComponentType> = {
  Database,
  MonitorSmartphone,
  Webhook,
  KeyRound,
  TerminalSquare,
  BrainCircuit,
  Cpu,
  Bot,
  ScanEye,
  PackageCheck,
  Boxes,
  Smartphone,
  LayoutGrid,
  PenTool,
  Sparkles,
  CircuitBoard,
  Rocket,
  Satellite,
  Compass,
  Gauge,
  Orbit,
  Code2,
  Image,
  Film,
  Layers,
  Lock,
  Network,
  Shield,
};

export interface TechnologyIconProps {
  name?: string | null;
  icon?: string | null;
  iconProvider?: TechIconProvider | null;
  iconKey?: string | null;
  customIconUrl?: string | null;
  customSvg?: string | null;
  brandColor?: string | null;
  colored?: boolean;
  size?: number;
  withBadge?: boolean;
  badgeClassName?: string;
  className?: string;
}

export const TechnologyIcon: React.FC<TechnologyIconProps> = memo(({
  name,
  icon,
  iconProvider,
  iconKey,
  customIconUrl,
  customSvg,
  brandColor,
  colored = true,
  size = 22,
  withBadge = false,
  badgeClassName = '',
  className = '',
}) => {
  const resolved = resolveTechnologyIconMeta(iconKey || name, icon);
  const effectiveColor =
    colored === false ? 'currentColor' : brandColor || resolved.brandColor || '#B7FF00';

  const renderGlyph = () => {
    // 1. Custom uploaded image (validated via sanitizeImageSrc to block unsafe schemes)
    const safeCustomUrl = sanitizeImageSrc(customIconUrl);
    if (safeCustomUrl) {
      return (
        <img
          src={safeCustomUrl}
          alt={name || resolved.label}
          width={size}
          height={size}
          style={{ width: size, height: size }}
          className={`object-contain select-none ${className}`}
          loading="lazy"
          decoding="async"
        />
      );
    }

    // 2. Custom inline SVG string (strictly sanitized and rendered via sandboxed data-URI <img> to prevent XSS)
    if (customSvg && customSvg.trim().toLowerCase().includes('<svg')) {
      const sanitized = validateAndSanitizeSvg(customSvg);
      if (sanitized.valid && sanitized.dataUri) {
        return (
          <img
            src={sanitized.dataUri}
            alt={name || resolved.label}
            width={size}
            height={size}
            style={{ width: size, height: size }}
            className={`object-contain select-none ${className}`}
            loading="lazy"
            decoding="async"
          />
        );
      }
    }

    // 3. Explicit or resolved provider
    const provider = iconProvider || resolved.provider;
    const keyToUse = iconKey || resolved.iconKey;

    if (provider === 'custom-svg' && CUSTOM_BRAND_SVGS[keyToUse]) {
      const CustomBrandComp = CUSTOM_BRAND_SVGS[keyToUse];
      return (
        <CustomBrandComp
          size={size}
          color={effectiveColor}
          className={className}
          style={{ filter: `drop-shadow(0 0 8px ${effectiveColor}40)` }}
        />
      );
    }

    if (provider === 'simple-icons' && SIMPLE_ICONS_MAP[keyToUse]) {
      const SiComp = SIMPLE_ICONS_MAP[keyToUse];
      const displayColor =
        keyToUse === 'SiGithub' && effectiveColor.toLowerCase() === '#181717'
          ? '#F8FAFC'
          : effectiveColor;
      return (
        <SiComp
          size={size}
          color={displayColor}
          className={className}
          style={{ filter: `drop-shadow(0 0 8px ${displayColor}40)` }}
        />
      );
    }

    if (provider === 'fa6' && FA6_ICONS_MAP[keyToUse]) {
      const FaComp = FA6_ICONS_MAP[keyToUse];
      return (
        <FaComp
          size={size}
          color={effectiveColor}
          className={className}
          style={{ filter: `drop-shadow(0 0 8px ${effectiveColor}40)` }}
        />
      );
    }

    // Check if resolved.iconKey exists in CUSTOM_BRAND_SVGS, SIMPLE_ICONS_MAP, or FA6_ICONS_MAP
    if (CUSTOM_BRAND_SVGS[resolved.iconKey]) {
      const CustomBrandComp = CUSTOM_BRAND_SVGS[resolved.iconKey];
      return (
        <CustomBrandComp
          size={size}
          color={effectiveColor}
          className={className}
          style={{ filter: `drop-shadow(0 0 8px ${effectiveColor}40)` }}
        />
      );
    }

    if (SIMPLE_ICONS_MAP[resolved.iconKey]) {
      const SiComp = SIMPLE_ICONS_MAP[resolved.iconKey];
      const displayColor =
        resolved.iconKey === 'SiGithub' && effectiveColor.toLowerCase() === '#181717'
          ? '#F8FAFC'
          : effectiveColor;
      return (
        <SiComp
          size={size}
          color={displayColor}
          className={className}
          style={{ filter: `drop-shadow(0 0 8px ${displayColor}40)` }}
        />
      );
    }

    if (FA6_ICONS_MAP[resolved.iconKey]) {
      const FaComp = FA6_ICONS_MAP[resolved.iconKey];
      return (
        <FaComp
          size={size}
          color={effectiveColor}
          className={className}
          style={{ filter: `drop-shadow(0 0 8px ${effectiveColor}40)` }}
        />
      );
    }

    const LucideComp = LUCIDE_ICONS_MAP[keyToUse] || LUCIDE_ICONS_MAP[resolved.iconKey] || Code2;
    return (
      <LucideComp
        size={size}
        color={effectiveColor}
        className={className}
        style={{ filter: `drop-shadow(0 0 8px ${effectiveColor}40)` }}
      />
    );
  };

  if (!withBadge) {
    return renderGlyph();
  }

  return (
    <div
      className={`inline-flex items-center justify-center rounded-xl border transition-colors duration-300 ${badgeClassName}`}
      style={{
        backgroundColor: `${effectiveColor}14`,
        borderColor: `${effectiveColor}38`,
        boxShadow: `0 0 18px ${effectiveColor}18`,
      }}
    >
      {renderGlyph()}
    </div>
  );
});

export interface SocialPlatformIconProps {
  platform?: string | null;
  size?: number;
  colored?: boolean;
  className?: string;
}

export const SocialPlatformIcon: React.FC<SocialPlatformIconProps> = ({
  platform,
  size = 18,
  colored = false,
  className = '',
}) => {
  const key = (platform || '').trim().toLowerCase();

  if (key.includes('github')) {
    return <FaGithub size={size} color={colored ? '#FFFFFF' : undefined} className={className} />;
  }
  if (key.includes('linkedin')) {
    return <FaLinkedin size={size} color={colored ? '#0A66C2' : undefined} className={className} />;
  }
  if (key.includes('facebook') || key === 'fb') {
    return <FaFacebook size={size} color={colored ? '#1877F2' : undefined} className={className} />;
  }
  if (key.includes('instagram') || key === 'ig') {
    return <FaInstagram size={size} color={colored ? '#E4405F' : undefined} className={className} />;
  }
  if (key.includes('twitter') || key === 'x') {
    return <FaXTwitter size={size} color={colored ? '#FFFFFF' : undefined} className={className} />;
  }
  if (key.includes('youtube') || key === 'yt') {
    return <FaYoutube size={size} color={colored ? '#FF0000' : undefined} className={className} />;
  }
  if (key.includes('tiktok')) {
    return <FaTiktok size={size} color={colored ? '#00F2FE' : undefined} className={className} />;
  }
  if (key.includes('pinterest')) {
    return <FaPinterest size={size} color={colored ? '#E60023' : undefined} className={className} />;
  }
  if (key.includes('whatsapp') || key.includes('wa')) {
    return <FaWhatsapp size={size} color={colored ? '#25D366' : undefined} className={className} />;
  }
  if (key.includes('telegram')) {
    return <FaTelegram size={size} color={colored ? '#26A5E4' : undefined} className={className} />;
  }
  if (key.includes('discord')) {
    return <FaDiscord size={size} color={colored ? '#5865F2' : undefined} className={className} />;
  }
  if (key.includes('behance')) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={colored ? '#1769FF' : 'currentColor'}
        className={className}
        aria-hidden="true"
      >
        <path d="M9.6 11.4c.9-.5 1.4-1.3 1.4-2.4 0-2.1-1.6-3.2-4.1-3.2H1v12.4h6.1c2.8 0 4.5-1.3 4.5-3.7 0-1.5-.7-2.6-2-3.1zM3.6 7.9h2.9c1.2 0 2 .5 2 1.5s-.8 1.5-2 1.5H3.6V7.9zm3.1 8.2H3.6v-3.2h3.2c1.4 0 2.2.5 2.2 1.6 0 1.1-.8 1.6-2.3 1.6zm9.2-8.8h4.9v1.3h-4.9V7.3zm2.5 2.2c-2.7 0-4.6 2-4.6 4.6 0 2.8 1.9 4.5 4.7 4.5 2.1 0 3.6-1 4.2-2.7h-2.2c-.3.6-1 .9-1.9.9-1.3 0-2.1-.7-2.2-2h6.5c.1-3.1-1.5-5.3-4.5-5.3zm-2.1 3.7c.2-1.2 1-1.9 2.1-1.9 1.2 0 2 .7 2.1 1.9h-4.2z" />
      </svg>
    );
  }
  if (key.includes('dribbble')) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={colored ? '#EA4C89' : 'currentColor'}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M19.13 5.09C15.22 9.14 10 10.44 2.25 10.94" />
        <path d="M21.75 12.84c-6.62-1.41-12.14 1-16.38 6.32" />
        <path d="M8.56 2.75c4.37 6 6 9.42 8 17.72" />
      </svg>
    );
  }
  if (key.includes('mail') || key.includes('email')) {
    return <Mail size={size} color={colored ? '#B7FF00' : undefined} className={className} />;
  }
  if (key.includes('phone') || key.includes('call')) {
    return <Phone size={size} color={colored ? '#38BDF8' : undefined} className={className} />;
  }
  if (key.includes('chat') || key.includes('message')) {
    return <MessageCircle size={size} color={colored ? '#B7FF00' : undefined} className={className} />;
  }

  return <Globe size={size} color={colored ? '#B7FF00' : undefined} className={className} />;
};

