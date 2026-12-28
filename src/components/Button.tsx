import React from 'react';
import { Link, type LinkProps } from 'react-router-dom';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'icon' | 'cta';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#B7FF00] hover:bg-[#B6FF24] text-[#050814] font-bold text-sm rounded-full shadow-[0_8px_24px_rgba(183, 255, 0,0.3)] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164BFF]',
  secondary:
    'inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#FFFFFF] hover:bg-[#F4F7FF] text-[#050814] border border-[#050814]/15 hover:border-[#164BFF] font-semibold text-sm rounded-full transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164BFF]',
  ghost:
    'inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-transparent hover:bg-[#F4F7FF] text-[#475569] hover:text-[#164BFF] font-medium text-sm rounded-full transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164BFF]',
  icon:
    'inline-flex items-center justify-center w-10 h-10 bg-[#B7FF00] hover:bg-[#B6FF24] text-[#050814] rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164BFF]',
  cta:
    'inline-flex items-center justify-center gap-2.5 px-6 py-3 bg-[#164BFF] hover:bg-[#0E38C0] text-[#FFFFFF] font-bold text-sm rounded-full shadow-[0_10px_28px_rgba(22, 75, 255,0.35)] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]',
};

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
};

export function NitroxButton({
  variant = 'primary',
  className = '',
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${VARIANT_CLASSES[variant]} disabled:opacity-55 ${className}`}
      {...rest}
    />
  );
}

type NitroxLinkButtonProps = LinkProps & {
  variant?: ButtonVariant;
};

export function NitroxLinkButton({
  variant = 'primary',
  className = '',
  ...rest
}: NitroxLinkButtonProps) {
  return <Link className={`${VARIANT_CLASSES[variant]} ${className}`} {...rest} />;
}
