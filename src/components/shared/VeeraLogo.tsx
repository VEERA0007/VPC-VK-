interface VeeraLogoProps {
  variant?: 'parent' | 'kids';
  size?: 'sm' | 'md';
}

export function VeeraLogo({ variant = 'parent', size = 'md' }: VeeraLogoProps) {
  const iconSize = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const fill = variant === 'kids' ? '#0D9488' : '#1E7CF2';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        viewBox="0 0 32 32"
        className={iconSize}
        fill="none"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="9" fill={fill} />
        <path
          d="M16 6.5L23.5 9.6V15.3C23.5 19.9 20.3 23.9 16 25.4C11.7 23.9 8.5 19.9 8.5 15.3V9.6L16 6.5Z"
          stroke="white"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M12.6 14.3L16 19.8L19.4 14.3"
          stroke="white"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={`font-display font-bold tracking-tight text-slate-900 ${size === 'sm' ? 'text-[15px]' : 'text-[17px]'}`}>
        {variant === 'kids' ? 'Veera Kids' : 'Veera'}
      </span>
    </span>
  );
}
