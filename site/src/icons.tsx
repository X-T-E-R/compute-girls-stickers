import type { JSX } from 'preact';

interface IconProps {
  size?: number;
  class?: string;
  filled?: boolean;
}

const baseProps = (size: number, cls?: string): JSX.SVGAttributes<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 1.85,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
  class: cls,
});

export function IconBrand({ size = 20, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="9.2" cy="10.2" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="10.2" r="1.2" fill="currentColor" stroke="none" />
      <path d="M8.5 14.6c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2" />
    </svg>
  );
}

export function IconSearch({ size = 16, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function IconDownload({ size = 15, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M12 4v11" />
      <path d="m7.5 11.5 4.5 4.5 4.5-4.5" />
      <path d="M4 20h16" />
    </svg>
  );
}

export function IconBasket({ size = 15, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M6 8h12l-1.2 11a2 2 0 0 1-2 1.8H9.2a2 2 0 0 1-2-1.8L6 8Z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </svg>
  );
}

export function IconCheck({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

export function IconPlus({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconClose({ size = 16, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

export function IconArrowLeft({ size = 16, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

export function IconArrowRight({ size = 16, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

export function IconCopy({ size = 15, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function IconLink({ size = 15, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M10 13a5 5 0 0 0 7.1 0l2.1-2.1a5 5 0 0 0-7.1-7.1L10.9 5" />
      <path d="M14 11a5 5 0 0 0-7.1 0L4.8 13.1a5 5 0 0 0 7.1 7.1l1.2-1.2" />
    </svg>
  );
}

export function IconCode({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <polyline points="8 7 3 12 8 17" />
      <polyline points="16 7 21 12 16 17" />
      <line x1="14" y1="5" x2="10" y2="19" />
    </svg>
  );
}

export function IconPlay({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <polygon points="7 5 19 12 7 19 7 5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconPause({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconGrid({ size = 15, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

export function IconStar({ size = 14, class: cls, filled = false }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <polygon
        points="12 2.8 14.9 8.7 21.4 9.6 16.7 14.2 17.8 20.6 12 17.5 6.2 20.6 7.3 14.2 2.6 9.6 9.1 8.7 12 2.8"
        fill={filled ? 'currentColor' : 'none'}
      />
    </svg>
  );
}

export function IconShuffle({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M16 3h5v5" />
      <path d="M4 20 21 3" />
      <path d="M21 16v5h-5" />
      <path d="M15 15l6 6" />
      <path d="M4 4l5 5" />
    </svg>
  );
}

export function IconRefresh({ size = 13, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M21 12a9 9 0 0 0-15.4-6.4L3 8" />
      <path d="M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 15.4 6.4L21 16" />
      <path d="M16 16h5v5" />
    </svg>
  );
}

export function IconMenu({ size = 16, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </svg>
  );
}

export function IconSidebar({ size = 15, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <line x1="9" y1="4" x2="9" y2="20" />
    </svg>
  );
}

export function IconChevronDown({ size = 13, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function IconHelp({ size = 15, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.6-2.4 2.1-2.4 3.4" />
      <circle cx="12" cy="17.2" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconGithub({ size = 15, class: cls }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class={cls}>
      <path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.53 2.87 8.37 6.84 9.73.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.63-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05a9.35 9.35 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.6.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z" />
    </svg>
  );
}

export function IconTrash({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M4 7h16" />
      <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
      <path d="M6.5 7 7.4 19a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4L17.5 7" />
    </svg>
  );
}

export function IconShare({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="m8.2 13.2 7.5 4.5M15.7 6.3l-7.5 4.5" />
    </svg>
  );
}
