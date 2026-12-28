import { useSite } from '../context/SiteContext';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import { OptimizedImage } from './OptimizedImage';

interface NitroxLogoProps {
  className?: string;
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl' | number;
  variant?: 'full' | 'mark' | string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'h-7',
  md: 'h-9',
  lg: 'h-11',
  xl: 'h-14',
};

/**
 * Official NITROX Technologies Brand Emblem.
 * Uses CMS `settings.logo_url` if customized in Admin, falling back to the
 * authentic uploaded brand logo (`/assets/nitrox-logo-official.png`).
 */
export function NitroxLogo({
  className = '',
  compact = false,
  size = 'md',
}: NitroxLogoProps) {
  const { settings } = useSite();
  const isNumericSize = typeof size === 'number';
  const heightClass = isNumericSize ? '' : SIZE_CLASSES[size];
  const logoSrc =
    sanitizeImageSrc(settings.logo_url) || '/assets/nitrox-logo-official.png';
  const heightPx = isNumericSize
    ? size
    : size === 'sm'
    ? 28
    : size === 'lg'
    ? 44
    : size === 'xl'
    ? 56
    : 36;
  const widthPx = compact ? 125 : 180;

  return (
    <div
      className={`inline-flex items-center select-none shrink-0 ${className}`}
      aria-label={settings.brand_name || 'NITROX Technologies'}
    >
      <OptimizedImage
        src={logoSrc}
        alt={`${settings.brand_name || 'NITROX Technologies'} Official Logo`}
        priority
        width={widthPx}
        height={heightPx}
        sizes={compact ? '125px' : '180px'}
        style={isNumericSize ? { height: `${size}px`, width: 'auto' } : undefined}
        className={`${heightClass} w-auto object-contain rounded-md ${
          compact ? 'max-w-[125px]' : 'max-w-[180px]'
        }`}
      />
    </div>
  );
}
